/** Channel matching rules (pure, no server deps). */
export const CATEGORIES = [
  'fashion', 'beauty', 'skincare', 'home', 'decor', 'electronics', 'gadgets', 'food', 'snacks', 'beverage', 'fitness',
  'wellness', 'jewelry', 'accessories', 'handmade', 'crafts', 'art', 'pets', 'kids', 'gifts', 'apparel', 'footwear',
  'bags', 'outdoor', 'coffee', 'stationery', 'candles', 'tech',
] as const;

export const COUNTRIES = ['US', 'IN', 'UK', 'CA', 'AU', 'EU', 'SG', 'GLOBAL'] as const;

export type Channel = { id: string; name: string; slug: string; url: string; tier: number; categories: string[]; countries: string[]; is_free: boolean };

/** Transparent rule-based match: category fit, country fit and tier. The reason says exactly why. */
export function scoreChannel(ch: Channel, niche: string | null, country: string | null) {
  const n = (niche || '').toLowerCase();
  const c = (country || '').toUpperCase();
  let score = 0;
  const why: string[] = [];
  if (n && ch.categories.includes(n)) {
    score += 60;
    why.push(`lists ${n} as a category`);
  } else if (ch.categories.includes('all')) {
    score += 40;
    why.push('accepts all categories');
  }
  if (c && ch.countries.includes(c)) {
    score += 30;
    why.push(`serves ${c}`);
  } else if (ch.countries.includes('GLOBAL')) {
    score += 20;
    why.push('open worldwide');
  }
  score += ch.tier === 1 ? 10 : ch.tier === 2 ? 6 : 3;
  return { score: Math.min(100, score), reason: why.length ? `Matched because it ${why.join(' and ')}.` : 'Weak match.' };
}

export function utmLink(baseUrl: string, slug: string) {
  const u = new URL(baseUrl);
  u.searchParams.set('utm_source', slug);
  u.searchParams.set('utm_medium', 'launch');
  u.searchParams.set('utm_campaign', 'storelaunch');
  return u.toString();
}

