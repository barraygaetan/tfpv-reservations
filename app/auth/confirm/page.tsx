import { Filigrane, Logo } from '@/components/Entete';
import { confirmerLien } from '@/app/login/actions';

export const dynamic = 'force-dynamic';

// Page d'arrivée du lien de l'e-mail. Les antivirus de messagerie ouvrent les liens pour les analyser :
// la connexion n'est donc validée qu'au clic sur le bouton, pour ne pas consommer le lien à leur place.
export default async function Confirmer({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string }> }) {
  const { token_hash = '', type = 'email' } = await searchParams;
  return (
    <main className="login">
      <Filigrane dessin="bananier" />
      <div className="card" style={{ maxWidth: 440, width: '100%' }}>
        <Logo className="logo" />
        <span className="eyebrow">Transit Fruits · Port-Vendres</span>
        <h1 className="titre">Connexion</h1>
        <p className="muted">Cliquez pour ouvrir votre espace Transit Fruits.</p>
        <form action={confirmerLien} className="col" style={{ gap: 10 }}>
          <input type="hidden" name="token_hash" value={token_hash} />
          <input type="hidden" name="type" value={type} />
          <button className="btn primaire">Se connecter</button>
        </form>
      </div>
    </main>
  );
}
