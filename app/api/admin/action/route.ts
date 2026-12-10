import { utilisateurCourant } from '@/lib/auth';
import { entier, isoValide, json, refus } from '@/lib/api';
import { callJson, one, query } from '@/lib/db';
import { slugify } from '@/lib/format';
import { supabaseAdmin } from '@/lib/supabase';

type Body = Record<string, unknown> & { action?: string };

export async function POST(req: Request) {
  const u = await utilisateurCourant();
  if (!u) return refus('Connexion requise.', 401);
  if (u.role !== 'admin') return refus('Accès en consultation seule.');
  const b = (await req.json().catch(() => ({}))) as Body;
  const acteur = u.email;
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? '';

  try {
    switch (b.action) {
      case 'publier_dispos': {
        const lignes = Array.isArray(b.lignes) ? b.lignes : [];
        if (!lignes.length || lignes.length > 2000) return json({ ok: false, message: 'Aucune ligne à publier.' });
        for (const l of lignes as Record<string, unknown>[]) {
          if (entier(l.navire_id) === null || entier(l.cip) === null || !isoValide(l.jour) || !['AM', 'PM'].includes(String(l.creneau)) || !(entier(l.quantite)! > 0))
            return json({ ok: false, message: 'Ligne invalide : rechargez la page et recommencez.' });
        }
        return json(await callJson('publier_dispos', [JSON.stringify(lignes), acteur]));
      }
      case 'modifier_dispo': {
        const id = entier(b.id), q = entier(b.quantite);
        if (id === null || !(q! > 0) || !isoValide(b.jour) || !['AM', 'PM'].includes(String(b.creneau))) return json({ ok: false, message: 'Valeurs invalides.' });
        await query('update dispos set quantite = $2, jour = $3, creneau = $4 where id = $1', [id, q, b.jour, b.creneau]);
        await query(`select journaliser($1, 'dispo_modifiee', $2)`, [acteur, JSON.stringify({ id, quantite: q, jour: b.jour, creneau: b.creneau })]);
        return json({ ok: true });
      }
      case 'supprimer_dispo': {
        const id = entier(b.id);
        if (id === null) return json({ ok: false, message: 'Ligne introuvable.' });
        await query('delete from dispos where id = $1', [id]);
        await query(`select journaliser($1, 'dispo_supprimee', $2)`, [acteur, JSON.stringify({ id })]);
        return json({ ok: true });
      }
      case 'annuler_ordre': {
        const id = entier(b.id);
        if (id === null) return json({ ok: false, message: 'Ordre introuvable.' });
        return json(await callJson('annuler_ordre', [id, null, acteur]));
      }
      case 'ajouter_destinataire': {
        const nom = String(b.nom ?? '').trim();
        if (!nom) return json({ ok: false, message: 'Saisissez le nom du destinataire.' });
        if (await one('select 1 from destinataires where lower(nom) = lower($1)', [nom])) return json({ ok: false, message: `${nom} existe déjà.` });
        await query('insert into destinataires (nom, slug) values ($1, $2)', [nom, slugify(nom)]);
        await query(`select journaliser($1, 'destinataire_ajoute', $2)`, [acteur, JSON.stringify({ nom })]);
        return json({ ok: true, message: `${nom} ajouté : copiez son lien pour le transmettre.` });
      }
      case 'renouveler_lien': {
        const id = entier(b.id);
        const r = await one<{ nom: string }>(`update destinataires set jeton = replace(gen_random_uuid()::text, '-', '') where id = $1 returning nom`, [id]);
        if (!r) return json({ ok: false, message: 'Destinataire introuvable.' });
        await query(`select journaliser($1, 'lien_renouvele', $2)`, [acteur, JSON.stringify({ nom: r.nom })]);
        return json({ ok: true, message: `Nouveau lien créé pour ${r.nom} : l'ancien ne fonctionne plus.` });
      }
      case 'activer_destinataire': {
        const id = entier(b.id), actif = b.actif === true;
        const r = await one<{ nom: string }>('update destinataires set actif = $2 where id = $1 returning nom', [id, actif]);
        if (!r) return json({ ok: false, message: 'Destinataire introuvable.' });
        return json({ ok: true, message: `Lien de ${r.nom} ${actif ? 'réactivé' : 'désactivé'}.` });
      }
      case 'ajouter_navire': {
        const nom = String(b.nom ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
        if (!/SEM \d+/.test(nom)) return json({ ok: false, message: 'Ajoutez la semaine au nom, ex. GHANA EXPRESS SEM 51.' });
        if (await one('select 1 from navires where nom = $1', [nom])) return json({ ok: false, message: `${nom} existe déjà.` });
        await query('insert into navires (nom) values ($1)', [nom]);
        await query(`select journaliser($1, 'navire_ajoute', $2)`, [acteur, JSON.stringify({ nom })]);
        return json({ ok: true, message: `${nom} ajouté : il apparaît dans la colonne Navire du collage.` });
      }
      case 'cloturer_navire': {
        return json(await callJson('cloturer_navire', [entier(b.id), String(b.confirmation ?? ''), acteur]));
      }
      case 'cutoff': {
        const h = String(b.heure ?? '');
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h)) return json({ ok: false, message: 'Heure invalide (hh:mm).' });
        await query('update parametres set heure_cutoff = $1, modifie_le = now() where id = 1', [h]);
        await query(`select journaliser($1, 'cutoff_modifie', $2)`, [acteur, JSON.stringify({ heure: h })]);
        return json({ ok: true, message: `Cut-off réglé à ${h.replace(':', ' h ')}.` });
      }
      case 'ajouter_exception': {
        if (!isoValide(b.jour) || !['ouvert', 'ferme'].includes(String(b.type))) return json({ ok: false, message: 'Date invalide.' });
        const d = new Date(`${b.jour}T12:00:00Z`).getUTCDay();
        if (b.type === 'ouvert' && d !== 6) return json({ ok: false, message: 'Seul un samedi peut être ouvert.' });
        await query('insert into calendrier_exceptions (jour, type) values ($1, $2) on conflict (jour) do update set type = excluded.type', [b.jour, b.type]);
        await query(`select journaliser($1, 'calendrier', $2)`, [acteur, JSON.stringify({ jour: b.jour, type: b.type })]);
        return json({ ok: true });
      }
      case 'retirer_exception': {
        if (!isoValide(b.jour)) return json({ ok: false, message: 'Date invalide.' });
        await query('delete from calendrier_exceptions where jour = $1', [b.jour]);
        return json({ ok: true });
      }
      case 'ajouter_utilisateur': {
        const nom = String(b.nom ?? '').trim(), email = String(b.email ?? '').trim().toLowerCase(), role = b.role === 'admin' ? 'admin' : 'tf';
        if (!nom) return json({ ok: false, message: 'Saisissez le nom.' });
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, message: 'E-mail invalide.' });
        if (await one('select 1 from utilisateurs where lower(email) = $1', [email])) return json({ ok: false, message: 'Cet e-mail a déjà un accès.' });
        await query('insert into utilisateurs (email, nom, role) values ($1, $2, $3)', [email, nom, role]);
        await query(`select journaliser($1, 'utilisateur_ajoute', $2)`, [acteur, JSON.stringify({ email, role })]);
        return json({ ok: true, message: `${nom} ajouté en accès ${role === 'admin' ? 'admin' : 'utilisateur TF'} : envoyez-lui l'invitation.` });
      }
      case 'role_utilisateur': {
        const role = b.role === 'admin' ? 'admin' : 'tf';
        const cible = await one<{ role: string; email: string }>('select role, email from utilisateurs where id = $1', [b.id]);
        if (!cible) return json({ ok: false, message: 'Utilisateur introuvable.' });
        const admins = await one<{ n: number }>(`select count(*)::int n from utilisateurs where role = 'admin'`);
        if (cible.role === 'admin' && role !== 'admin' && admins!.n <= 1) return json({ ok: false, message: 'Il faut garder au moins un admin.' });
        await query('update utilisateurs set role = $2 where id = $1', [b.id, role]);
        await query(`select journaliser($1, 'role_modifie', $2)`, [acteur, JSON.stringify({ email: cible.email, role })]);
        return json({ ok: true });
      }
      case 'retirer_utilisateur': {
        const cible = await one<{ role: string; email: string }>('select role, email from utilisateurs where id = $1', [b.id]);
        if (!cible) return json({ ok: false, message: 'Utilisateur introuvable.' });
        const admins = await one<{ n: number }>(`select count(*)::int n from utilisateurs where role = 'admin'`);
        if (cible.role === 'admin' && admins!.n <= 1) return json({ ok: false, message: 'Il faut garder au moins un admin.' });
        await query('delete from utilisateurs where id = $1', [b.id]);
        await query(`select journaliser($1, 'utilisateur_retire', $2)`, [acteur, JSON.stringify({ email: cible.email })]);
        return json({ ok: true, message: `${cible.email} n'a plus accès.` });
      }
      case 'inviter_utilisateur': {
        const cible = await one<{ email: string; nom: string }>('select email, nom from utilisateurs where id = $1', [b.id]);
        if (!cible) return json({ ok: false, message: 'Utilisateur introuvable.' });
        if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return json({ ok: false, message: 'Envoi d\'e-mails non configuré.' });
        const sb = supabaseAdmin();
        const { error } = await sb.auth.admin.inviteUserByEmail(cible.email, { redirectTo: `${site}/auth/callback` });
        if (error && !/already been registered/i.test(error.message)) return json({ ok: false, message: `Invitation non envoyée : ${error.message}` });
        if (error) {
          const { error: e2 } = await sb.auth.signInWithOtp({ email: cible.email, options: { emailRedirectTo: `${site}/auth/callback`, shouldCreateUser: false } });
          if (e2) return json({ ok: false, message: `Lien de connexion non envoyé : ${e2.message}` });
        }
        return json({ ok: true, message: `Invitation envoyée à ${cible.nom} (${cible.email}).` });
      }
      default:
        return refus('Action inconnue.', 400);
    }
  } catch (e) {
    console.error(e);
    return json({ ok: false, message: 'Erreur serveur : action non enregistrée.' }, 500);
  }
}
