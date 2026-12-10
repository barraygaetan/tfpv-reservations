import 'server-only';
import { cookies } from 'next/headers';
import { one } from './db';
import { supabaseServeur } from './supabase';
import type { Utilisateur, Destinataire } from './types';

export const DEV = process.env.NODE_ENV !== 'production' && !!process.env.DEV_LOGIN_EMAIL;

/** Utilisateur Transit Fruits connecté (admin ou tf), ou null. */
export async function utilisateurCourant(): Promise<Utilisateur | null> {
  let email: string | null = null;
  if (DEV) {
    const store = await cookies();
    if (store.get('dev_login')?.value === '1') email = process.env.DEV_LOGIN_EMAIL!;
  }
  if (!email && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const sb = await supabaseServeur();
    const { data } = await sb.auth.getUser();
    email = data.user?.email ?? null;
  }
  if (!email) return null;
  return one<Utilisateur>('select id, email, nom, role from utilisateurs where lower(email) = lower($1)', [email]);
}

/** Destinataire (mûrisserie) correspondant au jeton du lien, s'il est actif. */
export async function destinataireParJeton(jeton: string): Promise<Destinataire | null> {
  if (!/^[a-f0-9]{24,64}$/.test(jeton)) return null;
  return one<Destinataire>('select id, nom, slug, jeton, actif from destinataires where jeton = $1 and actif', [jeton]);
}
