import { destinataireParJeton } from '@/lib/auth';
import { entier, json, refus } from '@/lib/api';
import { query } from '@/lib/db';

export async function GET(req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const dest = await destinataireParJeton((await params).jeton);
  if (!dest) return refus('Lien invalide ou désactivé.', 404);
  const u = new URL(req.url);
  const navire = entier(u.searchParams.get('navire')), rang = entier(u.searchParams.get('rang'));
  if (navire === null || rang === null) return refus('Paramètres manquants.', 400);
  const rows = await query('select * from disponibilites($1, $2)', [navire, rang]);
  return json({ rows });
}
