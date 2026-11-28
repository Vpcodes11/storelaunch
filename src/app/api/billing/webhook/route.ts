import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { verifyWebhook } from '@/lib/payments/webhook-signature';
import { fulfilPayment, syncSubscription, type DodoPayment, type DodoSubscription } from '@/lib/payments/billing';

export const dynamic = 'force-dynamic';

/** Dodo Payments webhook. Subscribe to payment.succeeded and all subscription.* events. */
export async function POST(req: Request) {
  const secret = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  if (!secret) return NextResponse.json({ error: 'not configured' }, { status: 500 });
  const raw = await req.text();
  if (!verifyWebhook(raw, req.headers, secret)) return NextResponse.json({ error: 'bad signature' }, { status: 401 });

  const admin = createAdminClient();
  const id = req.headers.get('webhook-id') || '';
  if (id) {
    const { data } = await admin.from('webhook_events').select('id').eq('id', id).maybeSingle();
    if (data) return NextResponse.json({ received: true, duplicate: true });
  }
  const event = JSON.parse(raw) as { type: string; data: any };
  let outcome = 'ignored';
  if (event.type === 'payment.succeeded' && !event.data?.subscription_id) outcome = await fulfilPayment(event.data as DodoPayment);
  else if (event.type?.startsWith('subscription.') && event.data?.subscription_id) outcome = await syncSubscription(event.data as DodoSubscription);
  if (id) await admin.from('webhook_events').insert({ id, type: event.type || 'unknown' });
  return NextResponse.json({ received: true, outcome });
}
