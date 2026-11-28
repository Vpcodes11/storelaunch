import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse, getStore, isPaid } from '@/lib/session';
import { buildLaunchPlan } from '@/lib/launch';

export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { storeId } = await req.json().catch(() => ({}));
  const store = storeId ? await getStore(s.supabase, storeId) : null;
  if (!store) return NextResponse.json({ error: 'Store not found.' }, { status: 404 });
  if (!isPaid(store.plan_tier)) return NextResponse.json({ error: 'The 30-day plan is part of the Launch Kit.', upgrade: true }, { status: 402 });
  return NextResponse.json({ success: true, tasks: await buildLaunchPlan(store.id) });
}
