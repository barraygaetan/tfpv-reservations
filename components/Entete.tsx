import type { ReactNode } from 'react';

/** Dessin au trait (conteneur, grue) en filigrane du bandeau de titre. */
export function Filigrane({ largeur = 440 }: { largeur?: number }) {
  return (
    <svg className="filigrane" width={largeur} height={largeur * 210 / 440} viewBox="0 0 440 210" fill="none" stroke="#B5B5AF" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
      <path d="M262 0v22" /><path d="M255 22h14l-3 10h-8z" /><path d="M262 32 176 68M262 32l150-2" /><path d="M262 32 214 66M262 32l96 34" />
      <path d="M150 74 192 48h236l-42 26z" /><path d="M150 74h236v104H150z" /><path d="M386 74l42-26v104l-42 26z" />
      <path d="M162 80v92M174 80v92M186 80v92M198 80v92M210 80v92M222 80v92M234 80v92M246 80v92M258 80v92M270 80v92M282 80v92M294 80v92M306 80v92M318 80v92M330 80v92M342 80v92M354 80v92M366 80v92M376 80v92" />
      <path d="M398 72v92M414 62v92" /><path d="M392 100l30-18M392 134l30-18" />
      <path d="M150 182h236" /><path d="M60 198h380" strokeDasharray="2 6" />
    </svg>
  );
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
  droite?: ReactNode;
  surtitre: string;
  titre: string;
  intro?: string;
  onglets: [T, string][];
  actif: T;
  choisir: (o: T) => void;
}

/** En-tête blanc au coin signature, puis bandeau de titre gris avec onglets. */
export default function Entete<T extends string>({ outil = 'Réservations', droite, surtitre, titre, intro, onglets, actif, choisir }: Props<T>) {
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
        <Filigrane />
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
