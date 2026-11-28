import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  let database = false;
  try {
    database = !(await createAdminClient().from('channels').select('id', { head: true, count: 'exact' })).error;
  } catch {}
  const body: Record<string, unknown> = { ok: database };
  if (process.env.HEALTH_KEY && req.nextUrl.searchParams.get('key') === process.env.HEALTH_KEY) {
    const has = (k: string) => Boolean(process.env[k]);
    Object.assign(body, {
      database,
      shopify: has('SHOPIFY_API_KEY') && has('SHOPIFY_API_SECRET'),
      encryption: (process.env.ENCRYPTION_KEY || '').length === 64,
      ai: has('ANTHROPIC_API_KEY') || has('OPENAI_API_KEY'),
      billing: has('DODO_PAYMENTS_API_KEY') && has('DODO_PAYMENTS_WEBHOOK_KEY'),
      cron: has('CRON_SECRET'),
    });
  }
  return NextResponse.json(body, { status: database ? 200 : 503 });
}
