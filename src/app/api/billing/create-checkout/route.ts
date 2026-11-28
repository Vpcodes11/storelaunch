import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse, getStore } from '@/lib/session';
import { billingEnabled, createCheckout, productId, PAID, type PaidTier } from '@/lib/payments/billing';

export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { tier, storeId, currency } = await req.json().catch(() => ({}));
  if (!PAID.includes(tier)) return NextResponse.json({ error: 'Unknown plan.' }, { status: 400 });
  const store = storeId ? await getStore(s.supabase, storeId) : null;
  if (!store) return NextResponse.json({ error: 'Connect your Shopify store first.' }, { status: 400 });
  if (tier === 'growth' && store.billing_subscription_id) return NextResponse.json({ error: 'This store already has Growth. Manage it from Billing.' }, { status: 409 });
  const pid = productId(tier as PaidTier, currency === 'INR' ? 'INR' : 'USD');
  if (!billingEnabled() || !pid) return NextResponse.json({ error: 'Checkout is not available yet.' }, { status: 503 });
  try {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, '');
    const url = await createCheckout({
      productId: pid,
      email: s.user.email || undefined,
      metadata: { store_id: store.id, user_id: s.user.id, tier },
      returnUrl: `${appUrl}/dashboard?store=${store.id}&paid=1`,
    });
    return NextResponse.json({ url });
  } catch (e) {
    console.error('checkout failed', e);
    return NextResponse.json({ error: 'Could not start checkout. Please try again.' }, { status: 502 });
  }
}
