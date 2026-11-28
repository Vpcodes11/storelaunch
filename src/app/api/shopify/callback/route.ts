import { NextRequest, NextResponse } from 'next/server';
import { isValidShopDomain, verifyShopifyQueryHmac } from '@/lib/shopify/oauth';
import { encryptToken } from '@/lib/crypto';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { registerWebhooks, syncStore } from '@/lib/launch';

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const fail = (reason: string, message = 'Could not connect your store. Please try again.') => {
    console.error(`Shopify OAuth callback failed: ${reason}`);
    const res = NextResponse.redirect(new URL(`/dashboard?error=${encodeURIComponent(message)}`, req.nextUrl.origin));
    res.cookies.delete('shopify_oauth_state');
    return res;
  };

  // The store is attached to the signed-in account only. (Previously it fell back to the first profile in the database.)
  const { data: auth } = await createClient().auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL('/login?next=/dashboard', req.nextUrl.origin));

  const code = params.get('code');
  const shop = params.get('shop')?.trim().toLowerCase();
  const state = params.get('state');
  if (!code || !shop || !state) return fail('missing_parameters');
  if (!isValidShopDomain(shop)) return fail('invalid_shop_domain');
  if (!verifyShopifyQueryHmac(params)) return fail('hmac_verification_failed');
  const [savedState, savedShop] = (req.cookies.get('shopify_oauth_state')?.value || '').split(':');
  if (!savedState || savedState !== state || savedShop !== shop) return fail('state_mismatch', 'That Shopify login expired. Please connect again.');

  try {
    const tokenResponse = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: process.env.SHOPIFY_API_KEY, client_secret: process.env.SHOPIFY_API_SECRET, code }),
    });
    if (!tokenResponse.ok) return fail(`token_exchange_failed: ${tokenResponse.status}`);
    const accessToken = (await tokenResponse.json()).access_token;
    if (!accessToken) return fail('missing_access_token');
    const encrypted = encryptToken(accessToken);

    const admin = createAdminClient();
    // One shop belongs to one account. If another account installed it before, its data is removed.
    const { data: existing } = await admin.from('stores').select('id, user_id').eq('shop_domain', shop).maybeSingle();
    if (existing && existing.user_id !== auth.user.id) await admin.from('stores').delete().eq('id', existing.id);
    const { data: store, error } = await admin
      .from('stores')
      .upsert({ user_id: auth.user.id, shop_domain: shop, access_token_encrypted: encrypted, installed: true, updated_at: new Date().toISOString() }, { onConflict: 'shop_domain' })
      .select('id')
      .single();
    if (error || !store) return fail(`store_upsert_failed: ${error?.message}`);

    await registerWebhooks(shop, encrypted);
    try {
      await syncStore(store.id);
    } catch (e) {
      console.warn('initial sync failed', e);
    }

    const res = NextResponse.redirect(new URL(`/dashboard?store=${store.id}&connected=1`, req.nextUrl.origin));
    res.cookies.delete('shopify_oauth_state');
    return res;
  } catch (err) {
    return fail(`unhandled_exception: ${err instanceof Error ? err.message : String(err)}`);
  }
}
