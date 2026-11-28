import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse, getStore } from '@/lib/session';
import { portalUrl } from '@/lib/payments/billing';

export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { storeId } = await req.json().catch(() => ({}));
  const store = storeId ? await getStore(s.supabase, storeId) : null;
  if (!store?.billing_customer_id) return NextResponse.json({ error: 'No billing account for this store yet.' }, { status: 400 });
  try {
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/$/, '');
    return NextResponse.json({ url: await portalUrl(store.billing_customer_id, `${appUrl}/dashboard?store=${store.id}`) });
  } catch (e) {
    console.error('portal failed', e);
    return NextResponse.json({ error: 'Could not open billing.' }, { status: 502 });
  }
}
