'use client';
import { useState } from 'react';
import type { Ctx } from './types';

export default function Murisseries({ d, action }: Ctx) {
  const [nom, setNom] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null);
  const lien = (jeton?: string) => `${d.siteUrl || window.location.origin}/r/${jeton ?? ''}`;

  async function ajouter() {
    const r = await action({ action: 'ajouter_destinataire', nom });
    setMsg({ ok: r.ok, texte: r.message ?? '' });
    if (r.ok) setNom('');
  }
  async function copier(n: string, jeton?: string) {
    try { await navigator.clipboard.writeText(lien(jeton)); setMsg({ ok: true, texte: `Lien de ${n} copié : à transmettre au responsable de site.` }); }
    catch { setMsg({ ok: false, texte: `Copie impossible : sélectionnez le lien de ${n} à la main.` }); }
  }
  async function renouveler(id: number, n: string) {
    if (!window.confirm(`Créer un nouveau lien pour ${n} ? L'ancien lien ne fonctionnera plus.`)) return;
    const r = await action({ action: 'renouveler_lien', id });
    setMsg({ ok: r.ok, texte: r.message ?? '' });
  }
  async function activer(id: number, actif: boolean) {
    const r = await action({ action: 'activer_destinataire', id, actif });
    setMsg({ ok: r.ok, texte: r.message ?? '' });
  }

  return (
    <section className="card">
      <div className="entre">
        <div className="col" style={{ gap: 4, flex: '1 1 420px' }}>
          <h2>Mûrisseries et destinataires</h2>
          <p className="muted">Chaque destinataire a sa page « Réservation NOM » à une adresse dédiée, à transmettre au responsable de site. Le lien vaut accès : en cas de fuite, créez-en un nouveau.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="col">
            <label htmlFor="c-new">Nouveau destinataire</label>
            <input id="c-new" className="fld" placeholder="ex. CF Nantes" value={nom} onChange={(e) => { setNom(e.target.value); setMsg(null); }} style={{ width: 220 }} />
          </div>
          <button className="btn primaire" onClick={ajouter}>Ajouter</button>
        </div>
      </div>
      {msg && <p className={msg.ok ? 'msg' : 'msg err'}>{msg.texte}</p>}
      <div className="tableau">
        <table style={{ minWidth: 900 }}>
          <thead><tr><th>Mûrisserie / destinataire</th><th>Lien de la page</th><th>Statut</th><th /></tr></thead>
          <tbody>
            {d.destinataires.map((x) => (
              <tr key={x.id} style={x.actif ? undefined : { color: 'var(--gris)' }}>
                <td style={{ fontWeight: 700 }}>{x.nom}</td>
                <td style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, color: 'var(--texte2)', wordBreak: 'break-all' }}>{lien(x.jeton)}</td>
                <td><span className={`pill ${x.actif ? 'ok' : 'neutre'}`}>{x.actif ? 'Actif' : 'Désactivé'}</span></td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <a href={lien(x.jeton)} target="_blank" rel="noreferrer" className="btn primaire" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 34, marginRight: 6, textDecoration: 'none', fontSize: 13 }}>Ouvrir la page</a>
                  <button className="btn" style={{ minHeight: 34, fontSize: 13 }} onClick={() => copier(x.nom, x.jeton)}>Copier le lien</button>
                  <button className="btn gris" style={{ minHeight: 34, fontSize: 13, marginLeft: 6 }} onClick={() => renouveler(x.id, x.nom)}>Nouveau lien</button>
                  <button className="btn gris" style={{ minHeight: 34, fontSize: 13, marginLeft: 6 }} onClick={() => activer(x.id, !x.actif)}>{x.actif ? 'Désactiver' : 'Réactiver'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
