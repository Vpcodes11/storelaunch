import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptToken, decryptToken } from '../src/lib/crypto';
import { evaluateStoreReadiness } from '../src/lib/shopify/readiness';
import { sanitizeEthicalClaims } from '../src/lib/ai/provider';
import { verifyShopifyWebhookHmac } from '../src/lib/shopify/oauth';

process.env.ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
process.env.SHOPIFY_API_SECRET = 'test_shopify_secret_key';

console.log('Running StoreLaunch self-tests...');

const rawToken = 'shpat_live_998877665544332211';
const encrypted = encryptToken(rawToken);
assert.notEqual(encrypted, rawToken);
assert.equal(decryptToken(encrypted), rawToken);
console.log('Test 1 Passed: AES-256-GCM encryption/decryption roundtrip verified.');

const readiness = evaluateStoreReadiness(
  {
    has_refund_policy: false,
    has_shipping_policy: true,
    has_privacy_policy: true,
    has_contact_page: false,
    has_favicon: true,
    has_og_image: false,
  },
  [
    {
      title: 'Handcrafted Linen Shirt',
      description_word_count: 18,
      has_missing_alt: true,
      seo_title: null,
      has_images: false,
    },
  ]
);
assert.equal(readiness.score, 0);
assert.equal(readiness.issues.length, 7);
console.log('Test 2 Passed: 7-point Store Readiness Audit accurately flagged all 7 categories.');

assert.equal(sanitizeEthicalClaims('Crafted from 100% breathable organic cotton in India.'), true);
assert.equal(sanitizeEthicalClaims('Rated 4.9/5 stars by 10,000+ happy customers!'), false);
assert.equal(sanitizeEthicalClaims('Hurry, only 2 left in stock — selling out fast!'), false);
console.log('Test 3 Passed: Ethical AI filter blocks fake ratings, customer counts, and scarcity.');

const body = JSON.stringify({ id: 12345, domain: 'demo.myshopify.com' });
const validHmac = crypto
  .createHmac('sha256', process.env.SHOPIFY_API_SECRET)
  .update(body, 'utf8')
  .digest('base64');

assert.equal(verifyShopifyWebhookHmac(body, validHmac), true);
assert.equal(verifyShopifyWebhookHmac(body, 'short_invalid_sig'), false);
console.log('Test 4 Passed: Webhook HMAC verifier validates authentic payloads and safely rejects malformed headers.');

// Channel matching: category + country + tier, transparent reason.
import('../src/lib/matching').then(({ scoreChannel, utmLink }) => {
  const ch = { id: '1', name: 'X', slug: 'x', url: 'https://x', tier: 1, categories: ['fashion'], countries: ['IN'], is_free: true };
  const good = scoreChannel(ch, 'fashion', 'IN');
  assert.equal(good.score, 100);
  assert.match(good.reason, /fashion/);
  assert.ok(scoreChannel(ch, 'pets', 'US').score < 50);
  assert.equal(new URL(utmLink('https://shop.example/', 'reddit-edc')).searchParams.get('utm_source'), 'reddit-edc');
  console.log('Test 5 Passed: channel matching and UTM links.');
});

import('../src/lib/payments/webhook-signature').then(({ verifyWebhook }) => {
  const secret = 'whsec_' + Buffer.from('dodo-test-secret').toString('base64');
  const raw = '{"type":"payment.succeeded"}';
  const id = 'evt_1';
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', Buffer.from('dodo-test-secret')).update(`${id}.${ts}.${raw}`).digest('base64');
  const h = (s: string) => new Headers({ 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': s });
  assert.equal(verifyWebhook(raw, h(`v1,${sig}`), secret), true);
  assert.equal(verifyWebhook(raw, h('v1,AAAA'), secret), false);
  console.log('Test 6 Passed: Dodo webhook signatures verified.');
});
