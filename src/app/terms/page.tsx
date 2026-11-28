import { LegalPage, LEGAL } from '@/components/legal';

export const metadata = { title: 'Terms · StoreLaunch' };

export default function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>StoreLaunch is operated by {LEGAL.name}. By using it you agree to these terms.</p>
      <h2>The service</h2>
      <p>StoreLaunch connects to your Shopify store with read-only access, checks it for common launch problems, matches it to free launch channels and helps you write submissions. You submit to each channel yourself (or, on Done-For-You, we help as described at purchase). Channels set their own rules and may reject or remove listings; we do not guarantee acceptance, traffic or sales.</p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>Review all generated copy before posting. Follow each community&apos;s self-promotion rules.</li>
        <li>Only connect stores you own or are authorised to manage.</li>
      </ul>
      <h2>Payments</h2>
      <p>Payments are processed by Dodo Payments, our merchant of record. Launch Kit and Done-For-You are one-time purchases per store. Growth renews monthly until cancelled from Billing. See the <a className="underline" href="/refunds">refund policy</a>.</p>
      <h2>Liability</h2>
      <p>To the extent permitted by law, the service is provided &quot;as is&quot; and our liability is limited to the fees you paid in the 12 months before a claim.</p>
      <h2>Contact</h2>
      <p>{LEGAL.email} · Governing law: [ADD: jurisdiction]</p>
    </LegalPage>
  );
}
