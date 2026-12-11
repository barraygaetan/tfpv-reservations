import type { Destinataire, Dispo, EtatJour, LigneOrdre, Navire, Utilisateur } from '@/lib/types';

export interface DonneesAdmin {
  moi: Utilisateur;
  navires: Navire[];
  destinataires: (Pick<Destinataire, 'id' | 'nom'> & Partial<Destinataire>)[];
  lignes: LigneOrdre[];
  etats: Record<string, EtatJour>;
  dispos: Dispo[];
  params: { cutoff: string; aujourdhui: string };
  exceptions: { jour: string; type: 'ouvert' | 'ferme' }[];
  utilisateurs: (Utilisateur & { actif: boolean; provisoire: boolean; mdp_modifie_le: string | null })[];
  calendrier: { jour: string; ouvre: boolean; limite: string; verrouille: boolean }[];
  siteUrl: string;
}

export interface Ctx {
  d: DonneesAdmin;
  admin: boolean;
  recharger: () => Promise<void>;
  action: (corps: Record<string, unknown>) => Promise<{ ok: boolean; message?: string; [k: string]: unknown }>;
}

export function telecharger(blob: Blob, nom: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
