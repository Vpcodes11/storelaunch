import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { Dashboard, type DashboardData } from './dashboard-client';

export const dynamic = 'force-dynamic';

export default async function DashboardPage({ searchParams }: { searchParams: { store?: string; error?: string; paid?: string; connected?: string } }) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect('/login?next=/dashboard');

  const { data: stores } = await supabase
    .from('stores')
    .select('id, shop_domain, shop_name, primary_domain, installed, niche, target_country, audience, price_range, goal, readiness_score, readiness_issues, plan_tier, last_synced_at, billing_subscription_id, billing_customer_id, subscription_status')
    .order('created_at', { ascending: true });
  const store = (stores || []).find((s) => s.id === searchParams.store) || stores?.[0] || null;

  let channels: DashboardData['channels'] = [];
  let tasks: DashboardData['tasks'] = [];
  let orders: DashboardData['orders'] = [];
  let productCount = 0;
  if (store) {
    const [ch, t, o, p] = await Promise.all([
      supabase.from('store_channels').select('id, match_score, reason, copy, status, live_url, utm_link, channels(name, url, tier, is_free)').eq('store_id', store.id).order('match_score', { ascending: false }),
      supabase.from('launch_tasks').select('id, day, week_theme, title, description, done').eq('store_id', store.id).order('day'),
      supabase.from('attributed_orders').select('id, order_name, total_price, currency, utm_source, ordered_at').eq('store_id', store.id).order('ordered_at', { ascending: false }).limit(100),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('store_id', store.id),
    ]);
    // Free plan: only the top matches are revealed; the rest are sent without names or links.
    const isFree = store.plan_tier === 'free';
    channels = ((ch.data || []) as any[]).map((c, i) =>
      isFree && i >= 3 ? { ...c, copy: null, utm_link: '', live_url: null, channels: { name: '', url: '', tier: c.channels?.tier, is_free: true } } : c
    );
    tasks = t.data || [];
    orders = o.data || [];
    productCount = p.count || 0;
  }

  return (
    <Dashboard
      data={{ email: auth.user.email || '', stores: (stores || []).map((s) => ({ id: s.id, shop_domain: s.shop_domain })), store: store as any, channels, tasks, orders, productCount }}
      notice={searchParams.paid ? 'Payment received. Your plan updates within a minute; refresh if it has not yet.' : searchParams.connected ? 'Store connected and scanned.' : null}
      error={searchParams.error || null}
    />
  );
}
