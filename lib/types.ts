export type Creneau = 'AM' | 'PM';

export interface Navire { id: number; nom: string; statut: 'actif' | 'cloture'; references?: number; disponible?: number; reserve?: number }

export interface LigneOrdre {
  ordre_id: number; reference: string; jour: string; creneau: Creneau; rang: number;
  destinataire_id: number; destinataire: string; navire_id: number; navire: string;
  ligne_id: number; cip: number; libelle: string; quantite: number;
}

export interface EtatJour { jour: string; verrouille: boolean; limite: string; passe: boolean }

export interface CreneauOuvert { jour: string; creneau: Creneau; rang: number; limite: string }

export interface Dispo { id: number; navire_id: number; cip: number; libelle: string; jour: string; creneau: Creneau; rang: number; quantite: number; cree_le: string }

export interface Destinataire { id: number; nom: string; slug: string; jeton: string; actif: boolean }

export interface Utilisateur { id: string; email: string; nom: string; role: 'admin' | 'tf' }

export interface LigneSaisie { navire_id: number | ''; cip: string; quantite: string }

export interface Verification { index: number; libelle: string | null; type: 'ok' | 'vide' | 'cip' | 'quantite' | 'surbooking' | 'pas_encore_disponible'; message: string | null; restant: number | null; au_creneau: number }
