import type { ReactNode } from 'react';

export type Dessin = 'conteneur' | 'ancre' | 'carton-bananes' | 'bananier' | 'feuille-bananier' | 'feuille-banane' | 'bananes' | 'ananas';

/** Illustration au trait de la Compagnie Fruitière, en filigrane (fichier officiel, opacité 8 à 14 %). */
export function Filigrane({ dessin = 'conteneur' }: { dessin?: Dessin }) {
  return <img className="filigrane" src={`/illustrations/${dessin}.svg`} alt="" aria-hidden="true" width={594} height={602} />;
}

export function Logo({ className }: { className?: string }) {
  // Fichier officiel, utilisé tel quel (ni recoloré ni redessiné).
  return <img className={className} src="/logos/transit-fruits-groupe-cf.jpg" alt="Transit Fruits · Groupe Compagnie Fruitière" width={156} height={40} />;
}

export const Icone = {
  horloge: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  bateau: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 15h18l-2.5 4.5h-13z" /><path d="M6 15V9h12v6" /><path d="M9 9V6h6v3" /><path d="M2 21c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1" /></svg>,
  camion: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 7h12v9H2zM14 10h4.5l3.5 3.5V16h-8z" /><circle cx="6" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>,
  croix: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
};

export function initiales(nom: string) {
  return nom.split(/[\s-]+/).filter(Boolean).slice(0, 2).map((m) => m[0]!.toUpperCase()).join('');
}

interface Props<T extends string> {
  outil?: string;
  dessin?: Dessin;
  droite?: ReactNode;
  surtitre: string;
  titre: string;
  intro?: string;
  onglets: [T, string][];
  actif: T;
  choisir: (o: T) => void;
}

/** En-tête blanc au coin signature, puis bandeau de titre gris avec onglets. */
export default function Entete<T extends string>({ outil = 'Réservations', dessin = 'conteneur', droite, surtitre, titre, intro, onglets, actif, choisir }: Props<T>) {
  return (
    <>
      <header className="entete">
        <div className="in">
          <div className="marque">
            <Logo />
            <span className="sep" aria-hidden="true" />
            <span className="outil">{outil}</span>
          </div>
          {droite && <div className="droite">{droite}</div>}
        </div>
      </header>
      <section className="bandeau">
        <Filigrane dessin={dessin} />
        <div className="in">
          <span className="eyebrow">{surtitre}</span>
          <h1>{titre}</h1>
          {intro && <p className="intro">{intro}</p>}
          <div role="tablist" aria-label="Sections" className="onglets">
            {onglets.map(([o, l]) => (
              <button key={o} type="button" role="tab" aria-selected={actif === o} className="onglet" onClick={() => choisir(o)}>{l}</button>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
