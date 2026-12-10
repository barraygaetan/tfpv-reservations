import { destinataireParJeton } from '@/lib/auth';
import { entier, json, refus } from '@/lib/api';
import { callJson } from '@/lib/db';

export async function DELETE(_req: Request, { params }: { params: Promise<{ jeton: string; id: string }> }) {
  const p = await params;
  const dest = await destinataireParJeton(p.jeton);
  if (!dest) return refus('Lien invalide ou désactivé.', 404);
  const id = entier(p.id);
  if (id === null) return refus('Requête invalide.', 400);
  return json(await callJson('annuler_ordre', [id, dest.id, dest.nom]));
}
