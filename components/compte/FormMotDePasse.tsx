'use client';
import { useState } from 'react';
import { MDP_MIN, erreurNouveauMotDePasse } from '@/lib/motdepasse';

/** Formulaire de changement de mot de passe (premier accès ou page « Mon compte »). */
export default function FormMotDePasse({ email, premierAcces }: { email: string; premierAcces: boolean }) {
  const [actuel, setActuel] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    const err = erreurNouveauMotDePasse(nouveau, confirmation, email);
    if (err) { setMsg({ ok: false, texte: err }); return; }
    setEnvoi(true);
    const r = await fetch('/api/compte/mot-de-passe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actuel: premierAcces ? undefined : actuel, nouveau, confirmation })
    });
    const j = await r.json().catch(() => ({ ok: false, message: 'Erreur réseau : réessayez.' }));
    setEnvoi(false);
    if (j.ok && premierAcces) { window.location.href = j.redirection ?? '/admin'; return; }
    setMsg({ ok: j.ok, texte: j.message });
    if (j.ok) { setActuel(''); setNouveau(''); setConfirmation(''); }
  }

  return (
    <form onSubmit={envoyer} className="col" style={{ gap: 10 }}>
      {/* Champ caché pour que le gestionnaire de mots de passe du navigateur associe le bon e-mail. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      {!premierAcces && <>
        <label htmlFor="actuel">Mot de passe actuel</label>
        <input id="actuel" type="password" className="fld" required autoComplete="current-password" value={actuel} onChange={(e) => setActuel(e.target.value)} />
      </>}
      <label htmlFor="nouveau">Nouveau mot de passe</label>
      <input id="nouveau" type="password" className="fld" required minLength={MDP_MIN} autoComplete="new-password" aria-describedby="regle" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
      <span id="regle" className="muted" style={{ fontSize: 13 }}>{MDP_MIN} caractères minimum. Une phrase de plusieurs mots est facile à retenir et robuste.</span>
      <label htmlFor="confirmation">Confirmer le nouveau mot de passe</label>
      <input id="confirmation" type="password" className="fld" required autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
      <button className="btn primaire" disabled={envoi}>{envoi ? 'Enregistrement…' : 'Enregistrer mon mot de passe'}</button>
      {msg && <p className={msg.ok ? 'msg' : 'msg err'} role={msg.ok ? 'status' : 'alert'}>{msg.texte}</p>}
    </form>
  );
}
