import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { buildLaunchPlan, syncStore } from '@/lib/launch';

export const maxDuration = 300;

/** Weekly re-scan for Growth stores (Vercel Cron sends Authorization: Bearer CRON_SECRET). */
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const admin = createAdminClient();
  const weekAgo = new Date(Date.now() - 6 * 24 * 3600_000).toISOString();
  const { data: stores } = await admin
    .from('stores')
    .select('id')
    .eq('plan_tier', 'growth')
    .eq('installed', true)
    .or(`last_synced_at.is.null,last_synced_at.lt.${weekAgo}`)
    .limit(40);
  const started = Date.now();
  let done = 0;
  for (const st of stores || []) {
    if (Date.now() - started > 250_000) break;
    try {
      await syncStore(st.id);
      await buildLaunchPlan(st.id);
      done++;
    } catch (e) {
      console.warn('resync failed', st.id, (e as Error).message);
    }
  }
  return NextResponse.json({ resynced: done, due: stores?.length || 0 });
}
