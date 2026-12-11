import { utilisateurCourant } from '@/lib/auth';
import { entier, isoValide, json, refus } from '@/lib/api';
import { callJson, one, query } from '@/lib/db';
import { slugify } from '@/lib/format';
import { authIdDe, bloquer, creerOuDefinir, definirMotDePasse, supprimerCompteAuth } from '@/lib/comptes';
import { erreurMotDePasse } from '@/lib/motdepasse';
import { CleManquante } from '@/lib/supabase';

type Body = Record<string, unknown> & { action?: string };

const uuid = (v: unknown) => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : null);
const adminsActifs = async () => (await one<{ n: number }>(`select count(*)::int n from utilisateurs where role = 'admin' and actif`))!.n;

export async function POST(req: Request) {
  const u = await utilisateurCourant();
  if (!u) return refus('Connexion requise.', 401);
  if (u.role !== 'admin') return refus('Accès en consultation seule.');
  const b = (await req.json().catch(() => ({}))) as Body;
  const acteur = u.email;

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
      // ------------------------------------------------ comptes Transit Fruits
      case 'ajouter_utilisateur': {
        const nom = String(b.nom ?? '').trim(), email = String(b.email ?? '').trim().toLowerCase(), role = b.role === 'admin' ? 'admin' : 'tf';
        const mdp = typeof b.motDePasse === 'string' ? b.motDePasse : '';
        if (!nom) return json({ ok: false, message: 'Saisissez le nom.' });
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, message: 'E-mail invalide.' });
        const errMdp = erreurMotDePasse(mdp);
        if (errMdp) return json({ ok: false, message: `Mot de passe provisoire : ${errMdp}` });
        if (await one('select 1 from utilisateurs where lower(email) = $1', [email])) return json({ ok: false, message: 'Cet e-mail a déjà un accès.' });
        const compte = await creerOuDefinir(email, nom, mdp);
        try {
          await query('insert into utilisateurs (email, nom, role, auth_id, doit_changer_mdp) values ($1, $2, $3, $4, true)', [email, nom, role, compte.id]);
        } catch (e) {
          if (compte.nouveau) await supprimerCompteAuth(compte.id).catch(() => undefined);
          throw e;
        }
        await query(`select journaliser($1, 'compte_cree', $2)`, [acteur, JSON.stringify({ email, nom, role })]);
        return json({ ok: true, message: `Compte de ${nom} créé en accès ${role === 'admin' ? 'admin' : 'utilisateur TF'}.` });
      }
      case 'mdp_provisoire': {
        const cible = await one<{ id: string; email: string; nom: string }>('select id, email, nom from utilisateurs where id = $1', [uuid(b.id)]);
        if (!cible) return json({ ok: false, message: 'Utilisateur introuvable.' });
        if (cible.id === u.id) return json({ ok: false, message: 'Pour votre propre mot de passe, utilisez « Mon compte ».' });
        const mdp = typeof b.motDePasse === 'string' ? b.motDePasse : '';
        const errMdp = erreurMotDePasse(mdp);
        if (errMdp) return json({ ok: false, message: `Mot de passe provisoire : ${errMdp}` });
        const authId = await authIdDe(cible.id);
        const id = authId ? (await definirMotDePasse(authId, mdp), authId) : (await creerOuDefinir(cible.email, cible.nom, mdp)).id;
        await query('update utilisateurs set auth_id = $2, doit_changer_mdp = true where id = $1', [cible.id, id]);
        await query(`select journaliser($1, 'mot_de_passe_reinitialise', $2)`, [acteur, JSON.stringify({ email: cible.email })]);
        return json({ ok: true, message: `Nouveau mot de passe provisoire pour ${cible.nom} : il devra le changer à sa prochaine connexion.` });
      }
      case 'activer_utilisateur': {
        const actif = b.actif === true;
        const cible = await one<{ id: string; email: string; nom: string; role: string; actif: boolean }>('select id, email, nom, role, actif from utilisateurs where id = $1', [uuid(b.id)]);
        if (!cible) return json({ ok: false, message: 'Utilisateur introuvable.' });
        if (cible.id === u.id) return json({ ok: false, message: 'Vous ne pouvez pas désactiver votre propre compte.' });
        if (!actif && cible.role === 'admin' && (await adminsActifs()) <= 1) return json({ ok: false, message: 'Il faut garder au moins un admin actif.' });
        if (cible.actif === actif) return json({ ok: true, message: `${cible.nom} est déjà ${actif ? 'actif' : 'désactivé'}.` });
        // La base fait foi : dès cette ligne, les sessions en cours du compte sont refusées.
        await query('update utilisateurs set actif = $2 where id = $1', [cible.id, actif]);
        await query(`select journaliser($1, $2, $3)`, [acteur, actif ? 'compte_reactive' : 'compte_desactive', JSON.stringify({ email: cible.email })]);
        try {
          const authId = await authIdDe(cible.id);
          if (authId) await bloquer(authId, !actif);
        } catch (e) {
          console.error(e);
          return json({ ok: true, message: `${cible.nom} est ${actif ? 'réactivé' : 'désactivé'} dans l'app, mais Supabase n'a pas pu être mis à jour : recommencez dans un instant.` });
        }
        return json({ ok: true, message: actif ? `${cible.nom} peut à nouveau se connecter.` : `${cible.nom} ne peut plus se connecter ; ses sessions en cours sont refusées.` });
      }
      case 'role_utilisateur': {
        const role = b.role === 'admin' ? 'admin' : 'tf';
        const cible = await one<{ id: string; role: string; email: string; actif: boolean }>('select id, role, email, actif from utilisateurs where id = $1', [uuid(b.id)]);
        if (!cible) return json({ ok: false, message: 'Utilisateur introuvable.' });
        if (cible.id === u.id && role !== 'admin') return json({ ok: false, message: 'Vous ne pouvez pas retirer votre propre accès admin.' });
        if (cible.role === 'admin' && role !== 'admin' && cible.actif && (await adminsActifs()) <= 1) return json({ ok: false, message: 'Il faut garder au moins un admin actif.' });
        await query('update utilisateurs set role = $2 where id = $1', [cible.id, role]);
        await query(`select journaliser($1, 'role_modifie', $2)`, [acteur, JSON.stringify({ email: cible.email, role })]);
        return json({ ok: true });
      }
      case 'retirer_utilisateur': {
        const cible = await one<{ id: string; role: string; email: string; actif: boolean }>('select id, role, email, actif from utilisateurs where id = $1', [uuid(b.id)]);
        if (!cible) return json({ ok: false, message: 'Utilisateur introuvable.' });
        if (cible.id === u.id) return json({ ok: false, message: 'Vous ne pouvez pas retirer votre propre accès.' });
        if (cible.role === 'admin' && cible.actif && (await adminsActifs()) <= 1) return json({ ok: false, message: 'Il faut garder au moins un admin actif.' });
        const authId = await authIdDe(cible.id);
        await query('delete from utilisateurs where id = $1', [cible.id]);
        if (authId) await supprimerCompteAuth(authId);
        await query(`select journaliser($1, 'utilisateur_retire', $2)`, [acteur, JSON.stringify({ email: cible.email })]);
        return json({ ok: true, message: `${cible.email} n'a plus accès.` });
      }
      default:
        return refus('Action inconnue.', 400);
    }
  } catch (e) {
    if (e instanceof CleManquante) return json({ ok: false, message: 'Gestion des comptes non configurée : ajoutez SUPABASE_SERVICE_ROLE_KEY dans Vercel.' }, 500);
    console.error(e);
    return json({ ok: false, message: 'Erreur serveur : action non enregistrée.' }, 500);
  }
}
