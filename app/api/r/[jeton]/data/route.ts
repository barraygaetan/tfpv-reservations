import { destinataireParJeton } from '@/lib/auth';
import { json, refus } from '@/lib/api';
import { query, one } from '@/lib/db';
import { etatsJours, lignesOrdres } from '@/lib/requetes';

export async function GET(_req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const dest = await destinataireParJeton((await params).jeton);
  if (!dest) return refus('Lien invalide ou désactivé.', 404);
  const [navires, creneaux, lignes, p] = await Promise.all([
    query(`select id, nom from navires n where statut = 'actif' and exists (select 1 from dispos d where d.navire_id = n.id) order by id`),
    query(`select to_char(jour, 'YYYY-MM-DD') as jour, creneau, rang, to_char(limite, 'YYYY-MM-DD"T"HH24:MI:SS') as limite from creneaux_ouverts()`),
    lignesOrdres('where destinataire_id = $1 and jour >= maintenant_local()::date - 7', [dest.id]),
    one<{ heure: string }>(`select to_char(heure_cutoff, 'HH24"h"MI') as heure from parametres`)
  ]);
  const etats = await etatsJours(lignes.map((l) => l.jour));
  return json({ destinataire: { nom: dest.nom }, navires, creneaux, lignes, etats, cutoff: p?.heure });
}
