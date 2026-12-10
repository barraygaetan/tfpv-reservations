import { utilisateurCourant } from '@/lib/auth';
import { refus } from '@/lib/api';
import { classeur, reponseXlsx, type Cell } from '@/lib/xlsx';

// Exporte le tableau croisé tel qu'il est affiché (calculé dans le navigateur à partir des lignes d'ordres).
export async function POST(req: Request) {
  const u = await utilisateurCourant();
  if (!u) return refus('Connexion requise.', 401);
  const b = await req.json().catch(() => null);
  if (!b || !Array.isArray(b.entete) || !Array.isArray(b.lignes) || b.lignes.length > 20000) return refus('Requête invalide.', 400);
  const entete = b.entete.map((h: unknown) => String(h ?? '').slice(0, 100));
  const lignes: Cell[][] = b.lignes.map((l: unknown[]) => (Array.isArray(l) ? l : []).map((c) => (typeof c === 'number' ? c : c == null ? null : String(c).slice(0, 300))));
  const buf = await classeur(String(b.titre ?? 'KPI').slice(0, 31) || 'KPI', entete, lignes);
  return reponseXlsx(buf, `kpi_reservations_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
