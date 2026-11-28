import 'server-only';
import { createAdminClient } from '@/lib/supabase/server';
import { syncStoreAndProducts, shopifyGraphQL } from '@/lib/shopify/graphql';
import { evaluateStoreReadiness, type ReadinessIssue } from '@/lib/shopify/readiness';
import { scoreChannel, utmLink, type Channel } from '@/lib/matching';
export { CATEGORIES, COUNTRIES } from '@/lib/matching';

/** Pulls the shop from Shopify, stores products and readiness, then refreshes channel matches. */
export async function syncStore(storeId: string) {
  const admin = createAdminClient();
  const { data: store, error } = await admin.from('stores').select('id, shop_domain, access_token_encrypted, niche, target_country').eq('id', storeId).single();
  if (error || !store?.access_token_encrypted) throw new Error('Store is not connected. Reconnect it from the dashboard.');

  const { shopInfo, products } = await syncStoreAndProducts(store.shop_domain, store.access_token_encrypted);
  const readiness = evaluateStoreReadiness(shopInfo, products);
  const now = new Date().toISOString();

  const { primary_domain, ...shopColumns } = shopInfo as typeof shopInfo & { primary_domain?: string };
  await admin
    .from('stores')
    .update({ ...shopColumns, primary_domain: primary_domain || `https://${store.shop_domain}`, readiness_score: readiness.score, readiness_issues: readiness.issues, last_synced_at: now, updated_at: now })
    .eq('id', store.id);

  for (let i = 0; i < products.length; i += 100) {
    const rows = products.slice(i, i + 100).map((p) => ({ ...p, store_id: store.id, updated_at: now }));
    const { error: pErr } = await admin.from('products').upsert(rows, { onConflict: 'store_id,shopify_product_id' });
    if (pErr) throw new Error(pErr.message);
  }
  const ids = products.map((p) => p.shopify_product_id);
  // Remove products deleted in Shopify.
  const { data: existing } = await admin.from('products').select('id, shopify_product_id').eq('store_id', store.id);
  const gone = (existing || []).filter((p) => !ids.includes(p.shopify_product_id)).map((p) => p.id);
  if (gone.length) await admin.from('products').delete().in('id', gone);

  await matchChannels(store.id);
  return { productCount: products.length, score: readiness.score, issues: readiness.issues };
}

/** Recomputes channel matches for the store's niche/country. Keeps status, copy and live URLs. */
export async function matchChannels(storeId: string) {
  const admin = createAdminClient();
  const [{ data: store }, { data: channels }] = await Promise.all([
    admin.from('stores').select('id, shop_domain, primary_domain, niche, target_country').eq('id', storeId).single(),
    admin.from('channels').select('id, name, slug, url, tier, categories, countries, is_free').eq('active', true),
  ]);
  if (!store || !channels) return;
  const base = store.primary_domain || `https://${store.shop_domain}`;
  const rows = channels
    .map((ch) => ({ ch, ...scoreChannel(ch as Channel, store.niche, store.target_country) }))
    .filter((x) => x.score >= 50)
    .map((x) => ({ store_id: store.id, channel_id: x.ch.id, match_score: x.score, reason: x.reason, utm_link: utmLink(base, x.ch.slug), updated_at: new Date().toISOString() }));
  if (rows.length) await admin.from('store_channels').upsert(rows, { onConflict: 'store_id,channel_id' });
  // Channels that no longer match and were never touched are removed.
  const keep = rows.map((r) => r.channel_id);
  const { data: current } = await admin.from('store_channels').select('id, channel_id, status').eq('store_id', store.id);
  const stale = (current || []).filter((r) => !keep.includes(r.channel_id) && r.status === 'not_started').map((r) => r.id);
  if (stale.length) await admin.from('store_channels').delete().in('id', stale);
}

const WEEKS = ['Week 1: Fix the store', 'Week 2: Free shopping feeds', 'Week 3: Communities', 'Week 4: Editorial, deals and directories'];

/** Builds the 30-day plan from this store's real readiness issues and matched channels. Done tasks are kept. */
export async function buildLaunchPlan(storeId: string) {
  const admin = createAdminClient();
  const [{ data: store }, { data: matches }] = await Promise.all([
    admin.from('stores').select('id, readiness_issues').eq('id', storeId).single(),
    admin.from('store_channels').select('match_score, channels(name, tier, url)').eq('store_id', storeId).order('match_score', { ascending: false }),
  ]);
  if (!store) return 0;
  const tasks: Array<{ title: string; description: string }> = [];
  for (const issue of (store.readiness_issues || []) as ReadinessIssue[]) {
    tasks.push({ title: `Fix: ${issue.title}`, description: issue.description + (issue.affectedItems?.length ? ` Start with: ${issue.affectedItems.slice(0, 3).join(', ')}.` : '') });
  }
  const byTier = (t: number) => (matches || []).filter((m: any) => m.channels?.tier === t);
  const verbs: Record<number, string> = { 1: 'Set up', 2: 'Post on', 3: 'Pitch', 4: 'Apply to' };
  for (const tier of [1, 2, 3, 4]) {
    for (const m of byTier(tier) as any[]) {
      tasks.push({ title: `${verbs[tier]} ${m.channels.name}`, description: `Use your tailored copy and UTM link from the Channels list, then mark it submitted. ${m.channels.url}` });
    }
  }
  tasks.push({ title: 'Review results and double down', description: 'Check which UTM sources brought visits and orders, and repeat what worked.' });

  const plan = tasks.slice(0, 30).map((t, i) => ({ store_id: storeId, day: i + 1, week_theme: WEEKS[Math.min(3, Math.floor(i / 7.5))], ...t }));
  const { data: done } = await admin.from('launch_tasks').select('title').eq('store_id', storeId).eq('done', true);
  const doneTitles = new Set((done || []).map((d) => d.title));
  await admin.from('launch_tasks').delete().eq('store_id', storeId).eq('done', false);
  const fresh = plan.filter((t) => !doneTitles.has(t.title));
  if (fresh.length) await admin.from('launch_tasks').upsert(fresh, { onConflict: 'store_id,day,title' });
  return plan.length;
}

/** Subscribes the webhooks the app relies on. Compliance webhooks are set in the Partner dashboard. */
export async function registerWebhooks(shopDomain: string, encryptedToken: string) {
  const callbackUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/shopify/webhooks`;
  const mutation = `mutation Sub($topic: WebhookSubscriptionTopic!, $url: URL!) {
    webhookSubscriptionCreate(topic: $topic, webhookSubscription: { callbackUrl: $url, format: JSON }) { userErrors { message } }
  }`;
  for (const topic of ['APP_UNINSTALLED', 'ORDERS_CREATE']) {
    try {
      await shopifyGraphQL(shopDomain, encryptedToken, mutation, { topic, url: callbackUrl });
    } catch (e) {
      console.warn(`webhook ${topic} not registered for ${shopDomain}:`, (e as Error).message);
    }
  }
}
