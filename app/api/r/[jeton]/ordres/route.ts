import { destinataireParJeton } from '@/lib/auth';
import { entier, isoValide, json, refus } from '@/lib/api';
import { callJson } from '@/lib/db';

export async function POST(req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const dest = await destinataireParJeton((await params).jeton);
  if (!dest) return refus('Lien invalide ou désactivé.', 404);
  const b = await req.json().catch(() => null);
  if (!b || !isoValide(b.jour) || !['AM', 'PM'].includes(b.creneau) || !Array.isArray(b.lignes) || b.lignes.length > 60)
    return refus('Requête invalide.', 400);
  const lignes = b.lignes.map((l: Record<string, unknown>) => ({ navire_id: entier(l.navire_id), cip: entier(l.cip), quantite: entier(l.quantite) ?? 0 }));
  if (lignes.some((l: { navire_id: number | null; cip: number | null }) => l.navire_id === null || l.cip === null))
    return json({ ok: false, message: 'Chaque ligne doit avoir un navire et un CIP.' });
  const res = await callJson('enregistrer_ordre', [dest.id, entier(b.id), String(b.reference ?? '').slice(0, 60), b.jour, b.creneau, JSON.stringify(lignes), dest.nom]);
  return json(res);
}
