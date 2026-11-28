import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { isValidShopDomain, buildShopifyOAuthUrl } from '@/lib/shopify/oauth';
import { createClient } from '@/lib/supabase/server';

export async function GET(req: NextRequest) {
  const { data } = await createClient().auth.getUser();
  if (!data.user) {
    // Sign in first, then come straight back here to continue connecting this shop.
    const back = `/api/shopify/auth?shop=${encodeURIComponent(req.nextUrl.searchParams.get('shop') || '')}`;
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(back)}`, req.nextUrl.origin));
  }
  if (!process.env.SHOPIFY_API_KEY || !process.env.SHOPIFY_API_SECRET) {
    return NextResponse.redirect(new URL('/dashboard?error=Shopify+connection+is+not+configured+yet.', req.nextUrl.origin));
  }
  const shop = req.nextUrl.searchParams
    .get('shop')
    ?.trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '');
  if (!shop || !isValidShopDomain(shop)) {
    return NextResponse.redirect(new URL('/dashboard?error=Enter+your+store+as+your-store.myshopify.com', req.nextUrl.origin));
  }

  const state = crypto.randomBytes(16).toString('hex');
  const authUrl = buildShopifyOAuthUrl(shop, state);

  const res = NextResponse.redirect(authUrl);
  res.cookies.set('shopify_oauth_state', `${state}:${shop}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 600,
    path: '/',
  });
  return res;
}
