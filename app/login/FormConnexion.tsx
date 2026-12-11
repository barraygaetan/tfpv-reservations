'use client';
import { useState } from 'react';
import { Logo } from '@/components/Entete';
import { connexionDev } from './actions';

export default function FormConnexion({ erreur, dev }: { erreur?: string; dev: boolean }) {
  const [message, setMessage] = useState(erreur === 'session' ? 'Votre session a pris fin. Reconnectez-vous.' : '');
  const [envoi, setEnvoi] = useState(false);

  async function connecter(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnvoi(true);
    setMessage('');
    try {
      const r = await fetch('/api/auth/connexion', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: f.get('email'), motDePasse: f.get('motDePasse') })
      });
      const j = await r.json().catch(() => ({ ok: false, message: 'Erreur réseau : réessayez.' }));
      if (j.ok) { window.location.href = j.redirection; return; }
      setMessage(j.message);
    } catch {
      setMessage('Erreur réseau : réessayez.');
    }
    setEnvoi(false);
  }

  return (
    <div className="card" style={{ maxWidth: 440, width: '100%' }}>
      <Logo className="logo" />
      <span className="eyebrow">Transit Fruits · Port-Vendres</span>
      <h1 className="titre">Réservations des ordres de chargement</h1>
      <p className="muted">Espace Transit Fruits. Connectez-vous avec votre e-mail et votre mot de passe.</p>
      <form onSubmit={connecter} className="col" style={{ gap: 10 }}>
        <label htmlFor="email">E-mail</label>
        <input id="email" name="email" type="email" className="fld" required autoComplete="username" placeholder="prenom.nom@…" />
        <label htmlFor="motDePasse">Mot de passe</label>
        <input id="motDePasse" name="motDePasse" type="password" className="fld" required autoComplete="current-password" />
        <button className="btn primaire" disabled={envoi}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
      </form>
      {message && <p className="msg err" role="alert">{message}</p>}
      {dev && <form action={connexionDev}><button className="btn gris">Connexion de développement</button></form>}
      <p className="muted" style={{ fontSize: 12 }}>Mot de passe oublié : demandez à un administrateur Transit Fruits un mot de passe provisoire.</p>
      <p className="muted" style={{ fontSize: 12 }}>Mûrisseries : utilisez le lien de réservation transmis par Transit Fruits.</p>
    </div>
  );
}
