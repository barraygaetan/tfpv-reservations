import 'server-only';
import { query } from './db';
import type { EtatJour, LigneOrdre } from './types';

export const SQL_LIGNES = `select ordre_id::int, reference, to_char(jour, 'YYYY-MM-DD') as jour, creneau, rang, destinataire_id, destinataire,
  navire_id, navire, ligne_id::int, cip, libelle, quantite from v_lignes_ordres`;

/** État (clos, passé, heure limite) de chaque jour de chargement présent dans les lignes. */
export async function etatsJours(jours: string[]): Promise<Record<string, EtatJour>> {
  if (!jours.length) return {};
  const rows = await query<EtatJour>(
    `select to_char(j, 'YYYY-MM-DD') as jour, est_verrouille(j) as verrouille,
            to_char(heure_limite(j), 'YYYY-MM-DD"T"HH24:MI:SS') as limite, j < maintenant_local()::date as passe
     from unnest($1::date[]) j`, [Array.from(new Set(jours))]);
  return Object.fromEntries(rows.map((r) => [r.jour, r]));
}

export async function lignesOrdres(where = '', params: unknown[] = []): Promise<LigneOrdre[]> {
  return query<LigneOrdre>(`${SQL_LIGNES} ${where} order by rang, destinataire, reference, ligne_id`, params);
}
