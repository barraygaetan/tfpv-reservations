'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { EmailOtpType } from '@supabase/supabase-js';
import { one } from '@/lib/db';
import { DEV } from '@/lib/auth';
import { supabaseServeur } from '@/lib/supabase';

export type EtatLogin = { ok: boolean; message: string; email?: string; etape?: 'code' } | null;

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function envoyerLien(_prev: EtatLogin, form: FormData): Promise<EtatLogin> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, message: 'E-mail invalide.' };
  const connu = await one('select 1 from utilisateurs where lower(email) = $1', [email]);
  // Même réponse que l'adresse soit connue ou non, pour ne pas révéler la liste des utilisateurs.
  if (connu) {
    const sb = await supabaseServeur();
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback` } });
    if (error) {
      if (error.status === 429 || /rate limit/i.test(error.message))
        return { ok: false, message: "Trop d'e-mails envoyés récemment. Réessayez dans quelques minutes, ou utilisez le dernier code reçu.", email, etape: 'code' };
      return { ok: false, message: `Envoi impossible : ${error.message}` };
    }
  }
  return { ok: true, message: `Si ${email} a un accès, un e-mail vient de lui être envoyé avec un code de connexion.`, email, etape: 'code' };
}

/** Connexion avec le code reçu par e-mail (insensible aux antivirus qui ouvrent les liens). */
export async function verifierCode(_prev: EtatLogin, form: FormData): Promise<EtatLogin> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const code = String(form.get('code') ?? '').replace(/\s/g, '');
  if (!EMAIL_RE.test(email) || !/^\d{6,10}$/.test(code)) return { ok: false, message: 'Code invalide.', email, etape: 'code' };
  const sb = await supabaseServeur();
  const { error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) return { ok: false, message: 'Code incorrect ou expiré. Demandez un nouveau code.', email, etape: 'code' };
  redirect('/admin');
}

const TYPES: EmailOtpType[] = ['email', 'magiclink', 'signup', 'invite'];

/** Lien de l'e-mail : la connexion ne se fait qu'au clic sur le bouton (POST), jamais à l'ouverture du lien. */
export async function confirmerLien(form: FormData) {
  const token_hash = String(form.get('token_hash') ?? '');
  const t = String(form.get('type') ?? 'email') as EmailOtpType;
  const type: EmailOtpType = TYPES.includes(t) ? t : 'email';
  if (!/^[a-zA-Z0-9_-]{10,200}$/.test(token_hash)) redirect('/login?erreur=lien');
  const sb = await supabaseServeur();
  const { error } = await sb.auth.verifyOtp({ token_hash, type });
  if (error) redirect('/login?erreur=lien');
  redirect('/admin');
}

export async function connexionDev() {
  if (!DEV) return;
  (await cookies()).set('dev_login', '1', { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect('/admin');
}
