import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse, getStore, isPaid } from '@/lib/session';
import { buildLaunchPlan, syncStore } from '@/lib/launch';

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { storeId } = await req.json().catch(() => ({}));
  const store = storeId ? await getStore(s.supabase, storeId) : null;
  if (!store) return NextResponse.json({ error: 'Store not found.' }, { status: 404 });
  // Free stores can re-scan once an hour; paid plans any time.
  if (!isPaid(store.plan_tier) && store.last_synced_at && Date.now() - new Date(store.last_synced_at).getTime() < 3600_000) {
    return NextResponse.json({ error: 'Free re-scans are limited to one per hour.' }, { status: 429 });
  }
  try {
    const r = await syncStore(store.id);
    if (isPaid(store.plan_tier)) await buildLaunchPlan(store.id);
    return NextResponse.json({ success: true, ...r });
  } catch (e: any) {
    console.error('sync failed', e);
    return NextResponse.json({ error: e?.message?.startsWith('Store is not connected') ? e.message : 'Could not read your store from Shopify. Try again in a minute.' }, { status: 502 });
  }
}
