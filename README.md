# StoreLaunch

Launch help for new Shopify stores: a readiness scan (policies, contact page, images, alt text, SEO titles,
favicon/OG image), free launch channels matched to the store's category and market, AI-written submission
copy per channel, UTM links, a 30-day plan built from the store's own issues and channels, and (Growth)
weekly re-scans plus orders attributed to the UTM links.

Stack: Next.js 14 · Supabase (Postgres, magic-link auth, RLS) · Shopify Admin GraphQL · Dodo Payments · Vercel.

## Plans

| Plan | Billing | Includes |
| --- | --- | --- |
| Free | — | Readiness scan (1 re-scan/hour), top 3 matched channels |
| Launch Kit | one-time per store | All channels, AI copy, UTM links, 30-day plan |
| Done-For-You | one-time per store | Launch Kit + you (the owner) do the fixes and first submissions by hand |
| Growth | monthly | Launch Kit + weekly automatic re-scans + attributed orders |

## Deploy

1. **Supabase**: create a project, then `npx supabase link --project-ref <ref>` and `npx supabase db push`
   (schema, security fixes and the 40-channel catalogue). Auth > URL configuration: Site URL = your domain,
   redirect URL `https://<domain>/auth/callback`. Set SMTP (e.g. Resend) so magic links deliver.
2. **Shopify Partner dashboard**: create an app; App URL `https://<domain>`, redirect
   `https://<domain>/api/shopify/callback`; scopes as in `.env.example`. Set the three compliance webhooks
   (customers/data_request, customers/redact, shop/redact) to `https://<domain>/api/shopify/webhooks`.
   `orders/create` attribution needs protected customer data access approved for the app.
   `app/uninstalled` and `orders/create` are registered automatically on install.
3. **Dodo Payments**: create Launch Kit (one-time), Done-For-You (one-time) and Growth (monthly) products in
   USD (and optionally INR); webhook to `https://<domain>/api/billing/webhook` with payment.succeeded and
   subscription.* events.
4. **Vercel**: import the repo, set every variable in `.env.example`. `vercel.json` runs the re-scan cron
   daily (it re-scans Growth stores not scanned in 6 days).
5. Fill in the `[ADD: …]` placeholders on `/terms`, `/privacy`, `/refunds`.
6. Check `https://<domain>/api/health?key=<HEALTH_KEY>`, then install on a development store and buy
   Launch Kit with a Dodo test card.

## Develop

```bash
npm install
cp .env.example .env.local
npm run dev
npm run test:verify   # crypto, readiness, HMAC, matching, Dodo signatures
```
