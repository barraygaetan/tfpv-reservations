'use client';
import { useActionState, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Filigrane, Logo } from '@/components/Entete';
import { envoyerLien, verifierCode, connexionDev, type EtatLogin } from './actions';

function Formulaire() {
  const [envoiEtat, envoyer, envoi] = useActionState<EtatLogin, FormData>(envoyerLien, null);
  const [codeEtat, verifier, verif] = useActionState<EtatLogin, FormData>(verifierCode, null);
  const [retour, setRetour] = useState(false);
  const params = useSearchParams();
  const dev = process.env.NEXT_PUBLIC_DEV_LOGIN === '1';
  const etat = codeEtat ?? envoiEtat;
  const email = etat?.email ?? '';
  const etapeCode = !retour && etat?.etape === 'code';
  return (
    <div className="card" style={{ maxWidth: 440, width: '100%' }}>
      <Logo className="logo" />
      <span className="eyebrow">Transit Fruits · Port-Vendres</span>
      <h1 className="titre">Réservations des ordres de chargement</h1>
      {params.get('erreur') === 'lien' && !etat && (
        <p className="msg err">Ce lien de connexion a déjà servi ou a expiré. Demandez un nouveau code ci-dessous.</p>
      )}
      {!etapeCode ? (
        <>
          <p className="muted">Espace Transit Fruits. Saisissez votre e-mail : vous recevrez un e-mail de connexion.</p>
          <form action={(f) => { setRetour(false); envoyer(f); }} className="col" style={{ gap: 10 }}>
            <label htmlFor="email">E-mail</label>
            <input id="email" name="email" type="email" className="fld" required autoComplete="email" defaultValue={email} placeholder="prenom.nom@…" />
            <button className="btn primaire" disabled={envoi}>{envoi ? 'Envoi…' : 'Recevoir l’e-mail de connexion'}</button>
          </form>
        </>
      ) : (
        <>
          <p className="muted">Ouvrez l'e-mail reçu à <b>{email}</b> dans ce même navigateur et cliquez sur le lien, ou saisissez ici le code s'il en contient un.</p>
          <form action={verifier} className="col" style={{ gap: 10 }}>
            <input type="hidden" name="email" value={email} />
            <label htmlFor="code">Code reçu par e-mail</label>
            <input id="code" name="code" className="fld" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" maxLength={12} autoFocus placeholder="123456" style={{ fontSize: 22, letterSpacing: 6, textAlign: 'center' }} />
            <button className="btn primaire" disabled={verif}>{verif ? 'Vérification…' : 'Se connecter'}</button>
          </form>
          <button className="btn gris" style={{ marginTop: 8 }} onClick={() => setRetour(true)}>Changer d'e-mail / renvoyer un e-mail</button>
        </>
      )}
      {etat && <p className={etat.ok ? 'msg' : 'msg err'}>{etat.message}</p>}
      {dev && <form action={connexionDev}><button className="btn gris">Connexion de développement</button></form>}
      <p className="muted" style={{ fontSize: 12 }}>Mûrisseries : utilisez le lien de réservation transmis par Transit Fruits.</p>
    </div>
  );
}

export default function Login() {
  return (
    <main className="login">
      <Filigrane dessin="bananier" />
      <Suspense><Formulaire /></Suspense>
    </main>
  );
}
