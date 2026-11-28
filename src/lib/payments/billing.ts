import 'server-only';
import { createAdminClient } from '@/lib/supabase/server';

/**
 * Dodo Payments (merchant of record). Products are created in the Dodo dashboard and their IDs set as:
 *   DODO_PRODUCT_LAUNCH_KIT_USD / _INR   one-time
 *   DODO_PRODUCT_DFY_USD / _INR          one-time (done-for-you service)
 *   DODO_PRODUCT_GROWTH_USD / _INR       monthly subscription
 * _INR products are optional; Indian buyers fall back to USD.
 */
export type PaidTier = 'launch_kit' | 'dfy' | 'growth';
export const PAID: PaidTier[] = ['launch_kit', 'dfy', 'growth'];

const base = () => (process.env.DODO_PAYMENTS_ENVIRONMENT === 'live_mode' ? 'https://live.dodopayments.com' : 'https://test.dodopayments.com');
export const billingEnabled = () => Boolean(process.env.DODO_PAYMENTS_API_KEY);

export function productId(tier: PaidTier, currency: 'USD' | 'INR') {
  const k = tier.toUpperCase();
  return (currency === 'INR' ? process.env[`DODO_PRODUCT_${k}_INR`] : undefined) || process.env[`DODO_PRODUCT_${k}_USD`];
}

export function tierForProduct(id?: string | null): PaidTier | null {
  if (!id) return null;
  return PAID.find((t) => process.env[`DODO_PRODUCT_${t.toUpperCase()}_USD`] === id || process.env[`DODO_PRODUCT_${t.toUpperCase()}_INR`] === id) || null;
}

async function dodo<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${base()}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.DODO_PAYMENTS_API_KEY}`, ...(init.headers || {}) },
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Dodo ${init.method || 'GET'} ${path}: ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`);
  const t = await res.text();
  return (t ? JSON.parse(t) : null) as T;
}

export type DodoPayment = { payment_id: string; status?: string | null; subscription_id?: string | null; total_amount?: number; currency?: string; customer: { customer_id: string; email: string }; metadata?: Record<string, string>; product_cart?: Array<{ product_id: string }> | null };
export type DodoSubscription = { subscription_id: string; product_id: string; status: string; customer: { customer_id: string; email: string }; metadata?: Record<string, string> };

export async function createCheckout(opts: { productId: string; email?: string; metadata: Record<string, string>; returnUrl: string }) {
  const r = await dodo<{ checkout_url: string }>('/checkouts', {
    method: 'POST',
    body: JSON.stringify({ product_cart: [{ product_id: opts.productId, quantity: 1 }], ...(opts.email ? { customer: { email: opts.email } } : {}), metadata: opts.metadata, return_url: opts.returnUrl }),
  });
  return r.checkout_url;
}

export async function portalUrl(customerId: string, returnUrl: string) {
  const r = await dodo<{ link: string }>(`/customers/${encodeURIComponent(customerId)}/customer-portal/session?return_url=${encodeURIComponent(returnUrl)}`, { method: 'POST' });
  return r.link;
}

export const getSubscription = (id: string) => dodo<DodoSubscription>(`/subscriptions/${encodeURIComponent(id)}`);

const RANK: Record<string, number> = { free: 0, launch_kit: 1, dfy: 2, growth: 3 };

/** Best tier a store is entitled to: an active Growth subscription, else its best paid one-time order. */
async function recomputeTier(storeId: string, subscriptionActive: boolean) {
  const admin = createAdminClient();
  if (subscriptionActive) return 'growth';
  const { data } = await admin.from('orders').select('plan_tier').eq('store_id', storeId).eq('status', 'paid').in('plan_tier', ['launch_kit', 'dfy']);
  return (data || []).reduce((best, o) => (RANK[o.plan_tier] > RANK[best] ? o.plan_tier : best), 'free');
}

/** payment.succeeded: record the order and grant one-time tiers. */
export async function fulfilPayment(p: DodoPayment) {
  if (p.status && p.status !== 'succeeded') return 'not_succeeded';
  const admin = createAdminClient();
  const storeId = p.metadata?.store_id;
  const userId = p.metadata?.user_id;
  const tier = tierForProduct(p.product_cart?.[0]?.product_id) || (p.metadata?.tier as PaidTier | undefined);
  if (!storeId || !userId || !tier) return 'missing_metadata';
  const { data: store } = await admin.from('stores').select('id, user_id, subscription_status').eq('id', storeId).maybeSingle();
  if (!store || store.user_id !== userId) return 'store_mismatch';
  await admin.from('orders').upsert(
    {
      user_id: userId,
      store_id: storeId,
      provider: 'dodo',
      provider_order_id: p.payment_id,
      provider_payment_id: p.payment_id,
      plan_tier: tier,
      amount: (p.total_amount || 0) / 100,
      currency: p.currency === 'INR' ? 'INR' : 'USD',
      status: 'paid',
      paid_at: new Date().toISOString(),
    },
    { onConflict: 'provider_order_id' }
  );
  const subActive = store.subscription_status === 'active' || store.subscription_status === 'past_due';
  await admin.from('stores').update({ plan_tier: await recomputeTier(storeId, subActive), billing_customer_id: p.customer.customer_id }).eq('id', storeId);
  return 'granted';
}

/** subscription.*: keep the Growth plan in step with Dodo. */
export async function syncSubscription(sub: DodoSubscription) {
  const admin = createAdminClient();
  let storeId = sub.metadata?.store_id;
  if (!storeId) {
    const { data } = await admin.from('stores').select('id').eq('billing_subscription_id', sub.subscription_id).maybeSingle();
    storeId = data?.id;
  }
  if (!storeId || tierForProduct(sub.product_id) !== 'growth') return 'ignored';
  const active = sub.status === 'active' || sub.status === 'past_due';
  const terminal = ['cancelled', 'expired', 'failed'].includes(sub.status);
  await admin
    .from('stores')
    .update({
      plan_tier: await recomputeTier(storeId, active),
      subscription_status: sub.status,
      billing_subscription_id: terminal ? null : sub.subscription_id,
      billing_customer_id: sub.customer.customer_id,
    })
    .eq('id', storeId);
  return active ? 'active' : sub.status;
}
