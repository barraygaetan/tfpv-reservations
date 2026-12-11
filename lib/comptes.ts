import 'server-only';
import { one, query } from './db';
import { supabaseAdmin, supabaseSansSession } from './supabase';

// Opérations sur les comptes Supabase Auth des utilisateurs Transit Fruits.
// Appelées uniquement par les routes app/api/** ; aucun mot de passe n'est stocké ni journalisé.

const BLOQUE = '876000h'; // ~100 ans : Supabase refuse la connexion et le renouvellement de session

/** Identifiant Supabase Auth d'une adresse (colonne auth_id, sinon recherche dans Supabase et mémorisation). */
export async function authIdDe(utilisateurId: string): Promise<string | null> {
  const u = await one<{ email: string; auth_id: string | null }>('select email, auth_id from utilisateurs where id = $1', [utilisateurId]);
  if (!u) return null;
  if (u.auth_id) return u.auth_id;
  const id = await chercherParEmail(u.email);
  if (id) await query('update utilisateurs set auth_id = $2 where id = $1', [utilisateurId, id]);
  return id;
}

async function chercherParEmail(email: string): Promise<string | null> {
  const sb = supabaseAdmin();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u) return u.id;
    if (data.users.length < 1000) return null;
  }
  return null;
}

/**
 * Crée le compte Supabase Auth (adresse confirmée d'office, aucun e-mail envoyé) avec ce mot de passe,
 * ou, si l'adresse a déjà un compte, remplace son mot de passe. Renvoie l'identifiant et si le compte est nouveau.
 */
export async function creerOuDefinir(email: string, nom: string, motDePasse: string): Promise<{ id: string; nouveau: boolean }> {
  const sb = supabaseAdmin();
  const { data, error } = await sb.auth.admin.createUser({ email, password: motDePasse, email_confirm: true, user_metadata: { nom } });
  if (!error) return { id: data.user.id, nouveau: true };
  if (error.code !== 'email_exists' && !/already been registered/i.test(error.message)) throw error;
  const id = await chercherParEmail(email);
  if (!id) throw error;
  await definirMotDePasse(id, motDePasse);
  return { id, nouveau: false };
}

export async function definirMotDePasse(authId: string, motDePasse: string): Promise<void> {
  const { error } = await supabaseAdmin().auth.admin.updateUserById(authId, { password: motDePasse, email_confirm: true });
  if (error) throw error;
}

/** Bloque (ou débloque) le compte dans Supabase Auth : plus de connexion ni de renouvellement de session. */
export async function bloquer(authId: string, bloque: boolean): Promise<void> {
  const { error } = await supabaseAdmin().auth.admin.updateUserById(authId, { ban_duration: bloque ? BLOQUE : 'none' });
  if (error) throw error;
}

export async function supprimerCompteAuth(authId: string): Promise<void> {
  const { error } = await supabaseAdmin().auth.admin.deleteUser(authId);
  if (error && error.status !== 404) throw error;
}

/** Vrai si ce mot de passe est bien celui du compte (vérifié sans toucher à la session du navigateur). */
export async function motDePasseCorrect(email: string, motDePasse: string): Promise<boolean> {
  const sb = supabaseSansSession();
  const { data, error } = await sb.auth.signInWithPassword({ email, password: motDePasse });
  if (error || !data.session) return false;
  await sb.auth.signOut({ scope: 'local' }); // ferme la session de vérification
  return true;
}
