import { compteConnecte } from '@/lib/auth';
import { json, refus } from '@/lib/api';
import { definirMotDePasse, motDePasseCorrect } from '@/lib/comptes';
import { query } from '@/lib/db';
import { erreurNouveauMotDePasse } from '@/lib/motdepasse';
import { CleManquante, supabaseServeur } from '@/lib/supabase';

// Changement de mot de passe par l'utilisateur connecté :
// - premier accès avec un mot de passe provisoire (« Choisir mon mot de passe ») ;
// - page « Mon compte » : le mot de passe actuel est alors demandé.
export async function POST(req: Request) {
  const c = await compteConnecte();
  if (!c) return refus('Connexion requise.', 401);
  if (!c.sessionAuthId) return refus('Indisponible en connexion de développement.', 400);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const actuel = typeof b.actuel === 'string' ? b.actuel : '';
  const nouveau = typeof b.nouveau === 'string' ? b.nouveau : '';
  const confirmation = typeof b.confirmation === 'string' ? b.confirmation : '';

  const err = erreurNouveauMotDePasse(nouveau, confirmation, c.email);
  if (err) return json({ ok: false, message: err });

  try {
    if (c.doit_changer_mdp) {
      // Le mot de passe provisoire ne peut pas être gardé.
      if (await motDePasseCorrect(c.email, nouveau)) return json({ ok: false, message: 'Choisissez un mot de passe différent du mot de passe provisoire.' });
    } else {
      if (!actuel || !(await motDePasseCorrect(c.email, actuel))) return json({ ok: false, message: 'Mot de passe actuel incorrect.' });
      if (actuel === nouveau) return json({ ok: false, message: 'Le nouveau mot de passe doit être différent de l’actuel.' });
    }
    await definirMotDePasse(c.sessionAuthId, nouveau);
    // Supabase ferme toutes les sessions du compte au changement de mot de passe (y compris celles
    // ouvertes ailleurs) : on rouvre aussitôt celle de ce navigateur avec le nouveau mot de passe.
    const { error } = await (await supabaseServeur()).auth.signInWithPassword({ email: c.email, password: nouveau });
    if (error) console.error('reconnexion après changement de mot de passe', error.message);
    await query('update utilisateurs set doit_changer_mdp = false, mdp_modifie_le = now(), auth_id = coalesce(auth_id, $2) where id = $1', [c.id, c.sessionAuthId]);
    await query(`select journaliser($1, 'mot_de_passe_modifie', $2)`, [c.email, JSON.stringify({ email: c.email, premier_acces: c.doit_changer_mdp })]);
    return json({ ok: true, message: 'Mot de passe enregistré.', redirection: '/admin' });
  } catch (e) {
    if (e instanceof CleManquante) return json({ ok: false, message: 'Changement de mot de passe non configuré (clé serveur manquante).' }, 500);
    console.error(e);
    return json({ ok: false, message: 'Mot de passe non enregistré : réessayez.' }, 500);
  }
}
