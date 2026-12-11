import { Filigrane, Logo } from '@/components/Entete';

export default function Introuvable() {
  return (
    <main className="login">
      <Filigrane dessin="bananier" />
      <div className="card" style={{ maxWidth: 460 }}>
        <Logo className="logo" />
        <h1 className="titre">Lien invalide ou désactivé</h1>
        <p className="muted">Ce lien de réservation n'existe pas ou n'est plus actif. Demandez un nouveau lien à Transit Fruits Port-Vendres.</p>
      </div>
    </main>
  );
}
