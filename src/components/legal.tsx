import Link from 'next/link';

export const LEGAL = {
  name: process.env.NEXT_PUBLIC_LEGAL_NAME || '[ADD: legal business name]',
  email: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '[ADD: support email]',
};

/** Owner: complete every [ADD: …] before launch. */
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 text-sm leading-relaxed text-stone-700 [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:font-semibold [&_h2]:text-stone-900 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mb-1">
      <Link href="/" className="text-xs underline text-stone-500">← StoreLaunch</Link>
      <h1 className="mt-4 text-2xl font-bold text-stone-900">{title}</h1>
      <p className="text-xs text-stone-500">Last updated: [ADD: date] · {LEGAL.name}</p>
      {children}
    </main>
  );
}
