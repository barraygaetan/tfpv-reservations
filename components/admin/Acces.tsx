'use client';
import { useState } from 'react';
import type { Ctx } from './types';

const V = { color: 'var(--vert)', fontWeight: 700 }, T = { color: '#A3ACA7' }, P = { color: '#6B5310', fontWeight: 600 };
const MATRICE: [string, [string, React.CSSProperties][]][] = [
  ['Gestionnaire mûrisserie', [['Son site', P], ['Ses camions', P], ['Vue client', P], ['—', T], ['—', T], ['—', T]]],
  ['Admin', [['—', T], ['✓ Annuler, exporter', V], ['✓', V], ['✓', V], ['✓', V], ['✓', V]]],
  ['Utilisateur TF', [['—', T], ['✓ Lecture, export', V], ['✓ Lecture', V], ['—', T], ['✓', V], ['—', T]]]
];

export default function Acces({ d, action }: Ctx) {
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'tf' | 'admin'>('tf');
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null);

  async function faire(corps: Record<string, unknown>, okTexte?: string) {
    const r = await action(corps);
    setMsg({ ok: r.ok, texte: r.message ?? (r.ok ? okTexte ?? 'Enregistré.' : 'Action refusée.') });
    return r.ok;
  }

  return (
    <>
      <section className="card">
        <div className="col" style={{ gap: 4 }}>
          <h2>Types d'accès</h2>
          <p className="muted">Trois profils. Les gestionnaires mûrisserie entrent par le lien de leur page (onglet Mûrisseries) ; les utilisateurs Transit Fruits se connectent avec leur e-mail.</p>
        </div>
        <div className="tableau">
          <table style={{ minWidth: 900 }}>
            <thead><tr>{['Accès', 'Réserver des camions', 'Ordres de chargement', 'Consulter les dispos', 'Coller / modifier les dispos', 'KPI', 'Mûrisseries, accès et paramètres'].map((h, i) => <th key={h} style={i ? { textAlign: 'center' } : undefined}>{h}</th>)}</tr></thead>
            <tbody>
              {MATRICE.map(([p, cells]) => <tr key={p}><td style={{ fontWeight: 700 }}>{p}</td>{cells.map(([t, s], i) => <td key={i} style={{ textAlign: 'center', ...s }}>{t}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card">
        <div className="entre">
          <div className="col" style={{ gap: 4, flex: '1 1 360px' }}>
            <h2>Utilisateurs Transit Fruits</h2>
            <span className="muted">Accès admin ou utilisateur TF (consultation seule).</span>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <div className="col"><label htmlFor="u-nom">Nom</label><input id="u-nom" className="fld" placeholder="Prénom Nom" value={nom} onChange={(e) => setNom(e.target.value)} style={{ width: 170 }} /></div>
            <div className="col"><label htmlFor="u-mail">E-mail</label><input id="u-mail" className="fld" type="email" placeholder="prenom.nom@…" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: 230 }} /></div>
            <div className="col"><label htmlFor="u-role">Accès</label><select id="u-role" className="fld" value={role} onChange={(e) => setRole(e.target.value as 'tf' | 'admin')}><option value="tf">Utilisateur TF</option><option value="admin">Admin</option></select></div>
            <button className="btn primaire" onClick={async () => { if (await faire({ action: 'ajouter_utilisateur', nom, email, role })) { setNom(''); setEmail(''); } }}>Ajouter</button>
          </div>
        </div>
        {msg && <p className={msg.ok ? 'msg' : 'msg err'}>{msg.texte}</p>}
        <div className="tableau">
          <table style={{ minWidth: 760 }}>
            <thead><tr><th>Utilisateur</th><th>E-mail</th><th>Accès</th><th /></tr></thead>
            <tbody>
              {d.utilisateurs.map((u) => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 700 }}>{u.nom}{u.id === d.moi.id ? ' (vous)' : ''}</td>
                  <td style={{ color: 'var(--texte2)' }}>{u.email}</td>
                  <td>
                    <select className="fld" aria-label={`Accès de ${u.nom}`} value={u.role} onChange={(e) => faire({ action: 'role_utilisateur', id: u.id, role: e.target.value }, `${u.nom} passe en accès ${e.target.value === 'admin' ? 'admin' : 'utilisateur TF'}.`)}>
                      <option value="admin">Admin</option><option value="tf">Utilisateur TF</option>
                    </select>
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn" style={{ minHeight: 34, fontSize: 13 }} onClick={() => faire({ action: 'inviter_utilisateur', id: u.id })}>Envoyer l'invitation</button>
                    {u.id !== d.moi.id && <button className="btn" style={{ minHeight: 34, fontSize: 13, marginLeft: 6, borderColor: '#E3B8A6', background: 'var(--rouge-fond)', color: 'var(--rouge)' }} onClick={() => window.confirm(`Retirer l'accès de ${u.nom} ?`) && faire({ action: 'retirer_utilisateur', id: u.id })}>Retirer</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
