import { redirect } from 'next/navigation';
import { compteConnecte } from '@/lib/auth';
import { Filigrane, Logo } from '@/components/Entete';
import FormMotDePasse from '@/components/compte/FormMotDePasse';

export const dynamic = 'force-dynamic';

// Premier accès avec un mot de passe provisoire : passage obligatoire avant tout accès à l'app.
export default async function Choisir() {
  const c = await compteConnecte();
  if (!c) redirect('/login');
  if (!c.doit_changer_mdp) redirect('/admin');
  return (
    <main className="login">
      <Filigrane dessin="bananier" />
      <div className="card" style={{ maxWidth: 440, width: '100%' }}>
        <Logo className="logo" />
        <span className="eyebrow">Transit Fruits · Port-Vendres</span>
        <h1 className="titre">Choisir mon mot de passe</h1>
        <p className="muted">Bonjour {c.nom}. Vous vous êtes connecté avec un mot de passe provisoire : choisissez maintenant votre mot de passe personnel.</p>
        <FormMotDePasse email={c.email} premierAcces />
        <form action="/logout" method="post"><button className="btn gris">Annuler et me déconnecter</button></form>
      </div>
    </main>
  );
}
