import { utilisateurCourant } from '@/lib/auth';
import { entier, isoValide, refus } from '@/lib/api';
import { lignesOrdres } from '@/lib/requetes';
import { classeur, reponseXlsx } from '@/lib/xlsx';
import { isoToFr } from '@/lib/format';

export async function GET(req: Request) {
  const u = await utilisateurCourant();
  if (!u) return refus('Connexion requise.', 401);
  const s = new URL(req.url).searchParams;
  const conds: string[] = [], params: unknown[] = [];
  const nav = entier(s.get('navire')), dest = entier(s.get('destinataire')), jour = s.get('jour'), periode = s.get('periode');
  if (nav !== null) { params.push(nav); conds.push(`navire_id = $${params.length}`); }
  if (dest !== null) { params.push(dest); conds.push(`destinataire_id = $${params.length}`); }
  if (isoValide(jour)) { params.push(jour); conds.push(`jour = $${params.length}`); }
  if (periode === 'avenir') conds.push('jour >= maintenant_local()::date');
  if (periode === 'historique') conds.push('jour < maintenant_local()::date');
  const lignes = await lignesOrdres(conds.length ? 'where ' + conds.join(' and ') : '', params);
  const buf = await classeur('Ordres de chargement',
    ['Date', 'Créneau', 'Mûrisserie', 'Référence de chargement', 'Navire', 'CIP', 'Descriptif du GTIN', 'Palettes'],
    lignes.map((l) => [isoToFr(l.jour), l.creneau, l.destinataire, l.reference, l.navire, l.cip, l.libelle, l.quantite]));
  return reponseXlsx(buf, `ordres_de_chargement_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
