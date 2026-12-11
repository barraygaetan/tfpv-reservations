import { utilisateurCourant } from '@/lib/auth';
import { json, refus } from '@/lib/api';
import { query, one } from '@/lib/db';
import { etatsJours, lignesOrdres } from '@/lib/requetes';

export async function GET() {
  const u = await utilisateurCourant();
  if (!u) return refus('Connexion requise.', 401);
  const admin = u.role === 'admin';
  const [navires, destinataires, lignes, dispos, params, exceptions, utilisateurs] = await Promise.all([
    query('select id, nom, statut, nb_references as "references", disponible, reserve from v_bilan_navires order by statut, id'),
    query(admin ? 'select id, nom, slug, jeton, actif from destinataires order by nom' : 'select id, nom from destinataires order by nom'),
    lignesOrdres(),
    query(`select d.id::int, d.navire_id, d.cip, p.libelle, to_char(d.jour, 'YYYY-MM-DD') as jour, d.creneau, d.rang, d.quantite, d.cree_le
           from dispos d join produits p on p.cip = d.cip join navires n on n.id = d.navire_id where n.statut = 'actif'
           order by d.navire_id, d.rang, d.cip`),
    one(`select to_char(heure_cutoff, 'HH24:MI') as cutoff, to_char(maintenant_local(), 'YYYY-MM-DD') as aujourdhui from parametres`),
    admin ? query(`select to_char(jour, 'YYYY-MM-DD') as jour, type from calendrier_exceptions where jour >= current_date - 7 order by jour`) : [],
    admin ? query(`select id, email, nom, role, actif, doit_changer_mdp as provisoire, to_char(mdp_modifie_le at time zone 'Europe/Paris', 'DD/MM/YYYY') as mdp_modifie_le from utilisateurs order by actif desc, role, nom`) : []
  ]);
  const etats = await etatsJours(lignes.map((l) => l.jour));
  const calendrier = admin
    ? await query(`select to_char(d, 'YYYY-MM-DD') as jour, jour_ouvre(d::date) as ouvre,
         to_char(heure_limite(d::date), 'YYYY-MM-DD"T"HH24:MI:SS') as limite, est_verrouille(d::date) as verrouille
         from generate_series(maintenant_local()::date, maintenant_local()::date + 11, interval '1 day') d`)
    : [];
  return json({ moi: u, navires, destinataires, lignes, etats, dispos, params, exceptions, utilisateurs, calendrier,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? '' });
}
