import { pool } from './pool';

// État d'un compte Transit Fruits, lu à chaque requête par le middleware et par les routes API.
// Sans « server-only » pour servir au middleware ; ne contient ni clé ni mot de passe.

export interface EtatCompte {
  id: string;
  email: string;
  nom: string;
  role: 'admin' | 'tf';
  actif: boolean;
  doit_changer_mdp: boolean;
  auth_id: string | null;
}

/** Compte correspondant à la session (e-mail et identifiant Supabase Auth), ou null s'il n'existe pas. */
export async function etatCompte(email: string, authId: string | null): Promise<EtatCompte | null> {
  const r = await pool().query<EtatCompte>(
    'select id, email, nom, role, actif, doit_changer_mdp, auth_id from utilisateurs where lower(email) = lower($1)', [email]);
  const c = r.rows[0];
  if (!c) return null;
  // Session d'un autre compte Supabase portant la même adresse (compte supprimé puis recréé) : refusée.
  if (authId && c.auth_id && c.auth_id !== authId) return null;
  return c;
}

/** Mode développement local : connexion sans mot de passe avec DEV_LOGIN_EMAIL (jamais en production). */
export const DEV = process.env.NODE_ENV !== 'production' && !!process.env.DEV_LOGIN_EMAIL;
