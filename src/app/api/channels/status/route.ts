import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse } from '@/lib/session';

const STATUSES = ['not_started', 'submitted', 'live', 'rejected'];

export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { storeChannelId, status, liveUrl } = await req.json().catch(() => ({}));
  if (!STATUSES.includes(status)) return NextResponse.json({ error: 'Bad status.' }, { status: 400 });
  const live = typeof liveUrl === 'string' && /^https?:\/\//.test(liveUrl) ? liveUrl.slice(0, 500) : null;
  const { data, error } = await s.supabase.from('store_channels').update({ status, live_url: live, updated_at: new Date().toISOString() }).eq('id', storeChannelId).select('id');
  if (error || !data?.length) return NextResponse.json({ error: 'Channel not found.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
