import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser, isResponse, getStore, isPaid } from '@/lib/session';
import { buildLaunchPlan, matchChannels, CATEGORIES, COUNTRIES } from '@/lib/launch';

const Body = z.object({
  storeId: z.string().uuid(),
  niche: z.enum(CATEGORIES),
  target_country: z.enum(COUNTRIES),
  audience: z.string().max(200).optional().default(''),
  price_range: z.string().max(60).optional().default(''),
  goal: z.enum(['first_sales', 'brand_awareness', 'seo']).optional(),
});

/** The launch profile drives channel matching. */
export async function POST(req: NextRequest) {
  const s = await requireUser();
  if (isResponse(s)) return s;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Pick a category and a main market.' }, { status: 400 });
  const { storeId, ...profile } = parsed.data;
  const store = await getStore(s.supabase, storeId);
  if (!store) return NextResponse.json({ error: 'Store not found.' }, { status: 404 });
  const { error } = await s.supabase.from('stores').update({ ...profile, updated_at: new Date().toISOString() }).eq('id', storeId);
  if (error) return NextResponse.json({ error: 'Could not save.' }, { status: 500 });
  await matchChannels(storeId);
  if (isPaid(store.plan_tier)) await buildLaunchPlan(storeId);
  return NextResponse.json({ success: true });
}
