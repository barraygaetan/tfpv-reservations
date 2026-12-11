import Link from 'next/link';
import { redirect } from 'next/navigation';
import { compteConnecte } from '@/lib/auth';
import { Filigrane, Logo } from '@/components/Entete';
import FormMotDePasse from '@/components/compte/FormMotDePasse';

export const dynamic = 'force-dynamic';

// « Mon compte » : tout utilisateur Transit Fruits connecté peut changer son mot de passe.
export default async function MonCompte() {
  const c = await compteConnecte();
  if (!c) redirect('/login');
  if (c.doit_changer_mdp) redirect('/compte/choisir');
  return (
    <main className="login">
      <Filigrane dessin="bananier" />
      <div className="card" style={{ maxWidth: 440, width: '100%' }}>
        <Logo className="logo" />
        <span className="eyebrow">Transit Fruits · Port-Vendres</span>
        <h1 className="titre">Mon compte</h1>
        <p className="muted"><b>{c.nom}</b> · {c.email}<br />Accès {c.role === 'admin' ? 'admin' : 'utilisateur TF (consultation)'}</p>
        <h2 style={{ fontSize: 16, margin: '8px 0 0' }}>Changer mon mot de passe</h2>
        <FormMotDePasse email={c.email} premierAcces={false} />
        <Link href="/admin" className="btn gris">Retour à l'application</Link>
      </div>
    </main>
  );
}
