import { NextResponse } from 'next/server';
import { supabaseServeur } from '@/lib/supabase';

// Ancien format de lien (?code=…). Conservé pour les e-mails déjà envoyés.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  if (code) {
    const sb = await supabaseServeur();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL('/admin', url.origin));
  }
  return NextResponse.redirect(new URL('/login?erreur=lien', url.origin));
}
