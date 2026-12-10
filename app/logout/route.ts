import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { supabaseServeur } from '@/lib/supabase';

export async function POST(req: Request) {
  (await cookies()).delete('dev_login');
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) await (await supabaseServeur()).auth.signOut();
  return NextResponse.redirect(new URL('/login', req.url), 303);
}
