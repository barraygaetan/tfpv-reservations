import { destinataireParJeton } from '@/lib/auth';
import { entier, json, refus } from '@/lib/api';
import { callJson, one } from '@/lib/db';

export async function POST(req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const dest = await destinataireParJeton((await params).jeton);
  if (!dest) return refus('Lien invalide ou désactivé.', 404);
  const b = await req.json().catch(() => null);
  const rang = entier(b?.rang);
  if (rang === null || !Array.isArray(b?.lignes) || b.lignes.length > 60) return refus('Requête invalide.', 400);
  let exclure: number | null = entier(b.ordre_id);
  if (exclure !== null) {
    const o = await one('select 1 from ordres where id = $1 and destinataire_id = $2', [exclure, dest.id]);
    if (!o) exclure = null;
  }
  const lignes = b.lignes.map((l: Record<string, unknown>) => ({ navire_id: entier(l.navire_id), cip: String(l.cip ?? ''), quantite: String(l.quantite ?? '') }));
  const res = await callJson('verifier_lignes', [rang, JSON.stringify(lignes), exclure]);
  return json({ lignes: res });
}
