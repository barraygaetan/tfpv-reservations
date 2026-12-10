import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { json, refus } from '@/lib/api';
import { one, transaction } from '@/lib/db';

// Import initial du classeur maître (data/donnees_initiales.json), une seule fois sur une base vide.
// Protégé par la variable SETUP_TOKEN : la supprimer de Vercel une fois l'import fait désactive cette route.
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface Donnees {
  produits: [number, string, string | null, string | null][];
  destinataires: [string, string][];
  navires: string[];
  dispos: [string, number, string, string, number, string][];
  ordres: [string, string, string, string, [string, number, number][]][];
}

export async function GET(req: Request) {
  const attendu = process.env.SETUP_TOKEN ?? '';
  const recu = new URL(req.url).searchParams.get('token') ?? '';
  if (attendu.length < 32 || recu.length !== attendu.length || !timingSafeEqual(Buffer.from(recu), Buffer.from(attendu))) return refus('Introuvable.', 404);
  const deja = await one<{ n: number }>('select count(*)::int n from produits');
  if (deja!.n > 0) return json({ ok: false, message: 'Import déjà fait : la base contient des produits.' });

  const d: Donnees = JSON.parse(await readFile(path.join(process.cwd(), 'data', 'donnees_initiales.json'), 'utf8'));
  const res = await transaction(async (c) => {
    await c.query(`insert into produits (cip, libelle, code_article, origine)
      select * from unnest($1::int[], $2::text[], $3::text[], $4::text[])`,
      [d.produits.map((p) => p[0]), d.produits.map((p) => p[1]), d.produits.map((p) => p[2]), d.produits.map((p) => p[3])]);
    await c.query(`insert into destinataires (nom, slug) select * from unnest($1::text[], $2::text[]) on conflict (nom) do nothing`,
      [d.destinataires.map((x) => x[0]), d.destinataires.map((x) => x[1])]);
    await c.query(`insert into navires (nom) select unnest($1::text[]) on conflict (nom) do nothing`, [d.navires]);
    await c.query(`insert into dispos (navire_id, cip, jour, creneau, quantite, designation_collee, cree_par)
      select n.id, v.cip, v.jour, v.creneau, v.q, v.desig, 'import classeur'
      from unnest($1::text[], $2::int[], $3::date[], $4::text[], $5::int[], $6::text[]) v(nav, cip, jour, creneau, q, desig)
      join navires n on n.nom = v.nav`,
      [d.dispos.map((x) => x[0]), d.dispos.map((x) => x[1]), d.dispos.map((x) => x[2]), d.dispos.map((x) => x[3]), d.dispos.map((x) => x[4]), d.dispos.map((x) => x[5])]);
    let n = 0;
    for (const [dest, ref, jour, creneau, lignes] of d.ordres) {
      const o = await c.query(`insert into ordres (destinataire_id, reference, jour, creneau)
        select id, $2, $3, $4 from destinataires where nom = $1 returning id`, [dest, ref, jour, creneau]);
      if (!o.rows[0]) continue;
      for (const [nav, cip, q] of lignes) {
        await c.query(`insert into lignes (ordre_id, navire_id, cip, quantite) select $1, id, $3, $4 from navires where nom = $2`, [o.rows[0].id, nav, cip, q]);
      }
      n++;
    }
    await c.query(`select journaliser('import classeur', 'import_initial', $1)`, [JSON.stringify({ produits: d.produits.length, dispos: d.dispos.length, ordres: n })]);
    return { produits: d.produits.length, destinataires: d.destinataires.length, navires: d.navires.length, dispos: d.dispos.length, ordres: n };
  });
  return json({ ok: true, ...res });
}
