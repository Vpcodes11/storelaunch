import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse, getStore } from '@/lib/session';

/** Deletes the store and everything synced for it (RLS: own stores only). Uninstall the app in Shopify too. */
export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { storeId } = await req.json().catch(() => ({}));
  const store = storeId ? await getStore(s.supabase, storeId) : null;
  if (!store) return NextResponse.json({ error: 'Store not found.' }, { status: 404 });
  if (store.billing_subscription_id) return NextResponse.json({ error: 'Cancel the Growth subscription in Billing first.' }, { status: 409 });
  const { error } = await s.supabase.from('stores').delete().eq('id', store.id);
  if (error) return NextResponse.json({ error: 'Could not disconnect.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
