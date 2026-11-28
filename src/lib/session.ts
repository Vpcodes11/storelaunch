import 'server-only';
import { NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

export type Session = { supabase: SupabaseClient; user: User };

export async function requireUser(): Promise<Session | NextResponse> {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
  return { supabase, user: data.user };
}

export const isResponse = (x: unknown): x is NextResponse => x instanceof NextResponse;

export const PAID_TIERS = ['launch_kit', 'dfy', 'growth'] as const;
export const isPaid = (tier: string | null | undefined) => PAID_TIERS.includes(tier as any);

/** The user's store (RLS-scoped), without the token column. */
export async function getStore(supabase: SupabaseClient, storeId: string) {
  const { data } = await supabase
    .from('stores')
    .select('id, user_id, shop_domain, shop_name, primary_domain, currency, installed, niche, target_country, audience, price_range, goal, readiness_score, readiness_issues, plan_tier, last_synced_at, billing_subscription_id, billing_customer_id')
    .eq('id', storeId)
    .maybeSingle();
  return data;
}
