import { LegalPage, LEGAL } from '@/components/legal';

export const metadata = { title: 'Refunds · StoreLaunch' };

export default function Refunds() {
  return (
    <LegalPage title="Refund & Cancellation Policy">
      <h2>Launch Kit</h2>
      <p>[ADD: your rule, e.g. full refund within 14 days if you have not generated launch copy.]</p>
      <h2>Done-For-You</h2>
      <p>[ADD: e.g. full refund before work starts; none after submissions are made.]</p>
      <h2>Growth</h2>
      <p>Cancel any time from Billing; access continues to the end of the paid month. [ADD: refund rule.]</p>
      <h2>How to ask</h2>
      <p>Email {LEGAL.email} with your store domain.</p>
    </LegalPage>
  );
}
