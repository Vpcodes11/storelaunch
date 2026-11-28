import { LegalPage, LEGAL } from '@/components/legal';

export const metadata = { title: 'Privacy · StoreLaunch' };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <h2>What we collect</h2>
      <ul>
        <li>Your email address (for sign-in).</li>
        <li>From Shopify: store name, domain, currency, policy and page presence, and product titles, descriptions, prices, SEO fields and image URLs. Your access token is stored encrypted (AES-256-GCM).</li>
        <li>For orders that arrive through StoreLaunch UTM links (Growth): order number, total, currency, date and UTM fields. We do not store customer names, emails or addresses.</li>
        <li>Billing status from Dodo Payments; we never see card details.</li>
      </ul>
      <h2>How we use it</h2>
      <p>Only to run the service: scans, channel matching, launch plans and copy. Product text is sent to our AI provider (Anthropic or OpenAI) to write copy and is not used to train their models under their API terms.</p>
      <h2>Processors</h2>
      <p>Supabase (database, sign-in), Vercel (hosting), Anthropic / OpenAI (AI), Dodo Payments (billing), Resend (email).</p>
      <h2>Deletion</h2>
      <p>Disconnecting a store deletes its data. Uninstalling the app deletes it after Shopify&apos;s redact request (48 hours). To delete your account, email {LEGAL.email}.</p>
    </LegalPage>
  );
}
