import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isResponse } from '@/lib/session';

export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const { taskId, done } = await req.json().catch(() => ({}));
  const { data, error } = await s.supabase.from('launch_tasks').update({ done: Boolean(done) }).eq('id', taskId).select('id');
  if (error || !data?.length) return NextResponse.json({ error: 'Task not found.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
