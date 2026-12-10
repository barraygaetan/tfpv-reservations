'use client';
import { useActionState } from 'react';
import { envoyerLien, connexionDev } from './actions';

export default function Login() {
  const [etat, action, envoi] = useActionState(envoyerLien, null);
  const dev = process.env.NEXT_PUBLIC_DEV_LOGIN === '1';
  return (
    <main className="login">
      <div className="card" style={{ maxWidth: 420, width: '100%' }}>
        <span className="kicker" style={{ color: '#5B6660' }}>Transit Fruits Port-Vendres</span>
        <h1 className="titre">Réservations des ordres de chargement</h1>
        <p className="muted">Espace Transit Fruits. Saisissez votre e-mail : vous recevrez un lien de connexion.</p>
        <form action={action} className="col" style={{ gap: 10 }}>
          <label htmlFor="email">E-mail</label>
          <input id="email" name="email" type="email" className="fld" required autoComplete="email" placeholder="prenom.nom@…" />
          <button className="btn primaire" disabled={envoi}>{envoi ? 'Envoi…' : 'Recevoir le lien de connexion'}</button>
        </form>
        {etat && <p className={etat.ok ? 'msg' : 'msg err'}>{etat.message}</p>}
        {dev && <form action={connexionDev}><button className="btn">Connexion de développement</button></form>}
        <p className="muted" style={{ fontSize: 12 }}>Mûrisseries : utilisez le lien de réservation transmis par Transit Fruits.</p>
      </div>
    </main>
  );
}
