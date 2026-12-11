import { json } from '@/lib/api';
import { etatCompte } from '@/lib/compte';
import { query } from '@/lib/db';
import { supabaseServeur } from '@/lib/supabase';

// Connexion des utilisateurs Transit Fruits par e-mail et mot de passe.
// Même message pour toute erreur (adresse inconnue, mot de passe faux, compte désactivé) :
// la réponse ne révèle pas si une adresse a un accès.
const ECHEC = 'E-mail ou mot de passe incorrect.';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = String(b.email ?? '').trim().toLowerCase();
  const motDePasse = typeof b.motDePasse === 'string' ? b.motDePasse : '';
  if (!EMAIL_RE.test(email) || !motDePasse || motDePasse.length > 200) return json({ ok: false, message: ECHEC }, 401);

  try {
    const compte = await etatCompte(email, null);
    if (!compte || !compte.actif) return json({ ok: false, message: ECHEC }, 401);

    const sb = await supabaseServeur();
    const { data, error } = await sb.auth.signInWithPassword({ email, password: motDePasse });
    if (error || !data.user) {
      if (error?.status === 429) return json({ ok: false, message: 'Trop de tentatives. Réessayez dans quelques minutes.' }, 429);
      return json({ ok: false, message: ECHEC }, 401);
    }
    if (compte.auth_id && compte.auth_id !== data.user.id) {
      await sb.auth.signOut({ scope: 'local' });
      return json({ ok: false, message: ECHEC }, 401);
    }
    if (!compte.auth_id) await query('update utilisateurs set auth_id = $2 where id = $1', [compte.id, data.user.id]);
    return json({ ok: true, redirection: compte.doit_changer_mdp ? '/compte/choisir' : '/admin' });
  } catch (e) {
    console.error(e);
    return json({ ok: false, message: 'Connexion impossible pour le moment. Réessayez.' }, 500);
  }
}
