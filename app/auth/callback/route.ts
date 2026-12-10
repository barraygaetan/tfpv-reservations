import { NextResponse } from 'next/server';
import { supabaseServeur } from '@/lib/supabase';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  if (code) {
    const sb = await supabaseServeur();
    await sb.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL('/admin', url.origin));
}
