import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse, isPaid } from '@/lib/session';
import { writeChannelCopy } from '@/lib/ai/copy';

export const maxDuration = 60;

/** AI launch copy for one matched channel (paid plans). */
export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { storeChannelId } = await req.json().catch(() => ({}));
  // RLS: only returns the row if the store belongs to this user.
  const { data: sc } = await s.supabase.from('store_channels').select('id, stores(plan_tier)').eq('id', storeChannelId).maybeSingle();
  if (!sc) return NextResponse.json({ error: 'Channel not found.' }, { status: 404 });
  if (!isPaid((sc as any).stores?.plan_tier)) return NextResponse.json({ error: 'Launch copy is part of the Launch Kit.', upgrade: true }, { status: 402 });
  try {
    return NextResponse.json({ success: true, copy: await writeChannelCopy(sc.id) });
  } catch (e) {
    console.error('copy failed', e);
    return NextResponse.json({ error: 'The copywriter is unavailable right now. Please try again.' }, { status: 502 });
  }
}
