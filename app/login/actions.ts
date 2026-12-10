'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { DEV } from '@/lib/auth';
import { supabaseServeur } from '@/lib/supabase';

export async function envoyerLien(_prev: { message: string; ok: boolean } | null, form: FormData) {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, message: 'E-mail invalide.' };
  const connu = await one('select 1 from utilisateurs where lower(email) = $1', [email]);
  // Même réponse que l'adresse soit connue ou non, pour ne pas révéler la liste des utilisateurs.
  if (connu) {
    const sb = await supabaseServeur();
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback` } });
    if (error) return { ok: false, message: `Envoi impossible : ${error.message}` };
  }
  return { ok: true, message: `Si ${email} a un accès, un lien de connexion vient de lui être envoyé.` };
}

export async function connexionDev() {
  if (!DEV) return;
  (await cookies()).set('dev_login', '1', { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect('/admin');
}
