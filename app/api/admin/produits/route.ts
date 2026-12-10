import { utilisateurCourant } from '@/lib/auth';
import { json, refus } from '@/lib/api';
import { query } from '@/lib/db';

// Référentiel code article -> CIP et libellé, pour traduire les dispos collées
export async function GET() {
  const u = await utilisateurCourant();
  if (!u || u.role !== 'admin') return refus('Accès admin requis.');
  const rows = await query<{ code_article: string; cip: number; libelle: string }>('select code_article, cip, libelle from produits where code_article is not null');
  return json({ produits: Object.fromEntries(rows.map((r) => [r.code_article, [r.cip, r.libelle]])) });
}
