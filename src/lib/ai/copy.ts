import 'server-only';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/server';
import { generateStructuredJSON } from '@/lib/ai/provider';

const CopySchema = z.object({
  title: z.string().min(3),
  body: z.string().min(20),
  checklist: z.array(z.string()).max(6).default([]),
});
export type ChannelCopy = z.infer<typeof CopySchema>;

/** Writes launch copy for one matched channel from the store's real products, within the channel's limits. */
export async function writeChannelCopy(storeChannelId: string): Promise<ChannelCopy> {
  const admin = createAdminClient();
  const { data: sc } = await admin
    .from('store_channels')
    .select('id, store_id, utm_link, channels(name, url, tier, limits, tone_notes), stores(shop_name, shop_domain, niche, target_country, audience, price_range, currency)')
    .eq('id', storeChannelId)
    .single();
  if (!sc) throw new Error('Channel not found');
  const ch: any = sc.channels;
  const st: any = sc.stores;
  const { data: products } = await admin
    .from('products')
    .select('title, description_html, price_min, price_max, currency')
    .eq('store_id', sc.store_id)
    .eq('status', 'ACTIVE')
    .order('updated_at', { ascending: false })
    .limit(5);
  const productLines = (products || [])
    .map((p) => `- ${p.title} (${p.currency} ${p.price_min}${p.price_max !== p.price_min ? `–${p.price_max}` : ''}): ${(p.description_html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 300)}`)
    .join('\n');
  const limits = ch.limits || {};

  const raw = await generateStructuredJSON(
    CopySchema,
    `You write launch copy for small Shopify stores submitting to one specific channel. Follow the channel's tone notes and limits.
Use only facts in the store and product data. Do not invent materials, certifications, discounts, reviews, press, numbers or claims.
For Reddit, Facebook groups and forums: write a genuine, non-salesy post that would follow typical self-promotion rules, and put "Read the community rules before posting" first in the checklist.
Return JSON: {"title": string, "body": string, "checklist": string[] (short submission steps)}.`,
    `Channel: ${ch.name} (${ch.url})
Tone notes: ${ch.tone_notes}
Limits: title max ${limits.title_max ?? 150} chars, body max ${limits.body_max ?? limits.desc_max ?? 1000} chars.
Store: ${st.shop_name || st.shop_domain}; niche: ${st.niche || 'unknown'}; market: ${st.target_country || 'unknown'}; audience: ${st.audience || 'unknown'}; price range: ${st.price_range || 'unknown'}.
Link to use: ${sc.utm_link}
Products:
${productLines || '(no products synced)'}`
  );
  const copy: ChannelCopy = { title: raw.title, body: raw.body, checklist: raw.checklist ?? [] };
  copy.title = copy.title.slice(0, limits.title_max ?? 300);
  copy.body = copy.body.slice(0, limits.body_max ?? limits.desc_max ?? 5000);
  await admin.from('store_channels').update({ copy, updated_at: new Date().toISOString() }).eq('id', sc.id);
  return copy;
}
