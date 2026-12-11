import 'server-only';
import { cookies } from 'next/headers';
import { one } from './db';
import { DEV, etatCompte, type EtatCompte } from './compte';
import { supabaseServeur } from './supabase';
import type { Utilisateur, Destinataire } from './types';

export { DEV };

export interface Compte extends EtatCompte {
  /** Identifiant Supabase Auth de la session (null en connexion de développement). */
  sessionAuthId: string | null;
}

/** Compte Transit Fruits de la session, s'il existe et est actif (même avec un mot de passe provisoire). */
export async function compteConnecte(): Promise<Compte | null> {
  let email: string | null = null;
  let authId: string | null = null;
  if (DEV) {
    const store = await cookies();
    if (store.get('dev_login')?.value === '1') email = process.env.DEV_LOGIN_EMAIL!;
  }
  if (!email && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    const sb = await supabaseServeur();
    const { data } = await sb.auth.getUser();
    email = data.user?.email ?? null;
    authId = data.user?.id ?? null;
  }
  if (!email) return null;
  const c = await etatCompte(email, authId);
  if (!c || !c.actif) return null;
  return { ...c, sessionAuthId: authId };
}

/** Utilisateur autorisé à utiliser l'app : compte actif dont le mot de passe n'est plus provisoire. */
export async function utilisateurCourant(): Promise<Utilisateur | null> {
  const c = await compteConnecte();
  if (!c || c.doit_changer_mdp) return null;
  return { id: c.id, email: c.email, nom: c.nom, role: c.role };
}

/** Destinataire (mûrisserie) correspondant au jeton du lien, s'il est actif. */
export async function destinataireParJeton(jeton: string): Promise<Destinataire | null> {
  if (!/^[a-f0-9]{24,64}$/.test(jeton)) return null;
  return one<Destinataire>('select id, nom, slug, jeton, actif from destinataires where jeton = $1 and actif', [jeton]);
}
