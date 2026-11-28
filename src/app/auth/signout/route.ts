import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  await createClient().auth.signOut();
  return NextResponse.redirect(new URL('/', req.url), 303);
}
