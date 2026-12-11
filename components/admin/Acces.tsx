'use client';
import { useState } from 'react';
import type { Ctx } from './types';
import { MDP_MIN, erreurMotDePasse, genererMotDePasse } from '@/lib/motdepasse';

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
  const [mdp, setMdp] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null);
  // Mot de passe provisoire affiché une seule fois : il n'est gardé que dans cet écran, jamais rechargé du serveur.
  const [affiche, setAffiche] = useState<{ nom: string; email: string; mdp: string } | null>(null);
  const [copie, setCopie] = useState(false);

  async function faire(corps: Record<string, unknown>, okTexte?: string) {
    const r = await action(corps);
    setMsg({ ok: r.ok, texte: r.message ?? (r.ok ? okTexte ?? 'Enregistré.' : 'Action refusée.') });
    return r.ok;
  }

  function montrer(nom: string, email: string, mdp: string) {
    setCopie(false);
    setAffiche({ nom, email, mdp });
  }

  async function ajouter() {
    const err = erreurMotDePasse(mdp);
    if (err) { setMsg({ ok: false, texte: `Mot de passe provisoire : ${err}` }); return; }
    if (await faire({ action: 'ajouter_utilisateur', nom, email, role, motDePasse: mdp })) {
      montrer(nom, email.trim().toLowerCase(), mdp);
      setNom(''); setEmail(''); setMdp('');
    }
  }

  async function reinitialiser(u: { id: string; nom: string; email: string }) {
    if (!window.confirm(`Donner un nouveau mot de passe provisoire à ${u.nom} ?\nSon mot de passe actuel cessera de fonctionner et il devra en choisir un nouveau à sa prochaine connexion.`)) return;
    const nouveau = genererMotDePasse();
    if (await faire({ action: 'mdp_provisoire', id: u.id, motDePasse: nouveau })) montrer(u.nom, u.email, nouveau);
  }

  async function copier() {
    if (!affiche) return;
    try { await navigator.clipboard.writeText(affiche.mdp); setCopie(true); } catch { setCopie(false); }
  }

  return (
    <>
      <section className="card">
        <div className="col" style={{ gap: 4 }}>
          <h2>Types d'accès</h2>
          <p className="muted">Trois profils. Les gestionnaires mûrisserie entrent par le lien de leur page (onglet Mûrisseries) ; les utilisateurs Transit Fruits se connectent avec leur e-mail et leur mot de passe.</p>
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
        <div className="col" style={{ gap: 4 }}>
          <h2>Utilisateurs Transit Fruits</h2>
          <span className="muted">Accès admin ou utilisateur TF (consultation seule). À la création, donnez un mot de passe provisoire : la personne choisira le sien à sa première connexion. Aucun e-mail n'est envoyé.</span>
        </div>
        <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
          <div className="col"><label htmlFor="u-nom">Nom</label><input id="u-nom" className="fld" placeholder="Prénom Nom" value={nom} onChange={(e) => setNom(e.target.value)} style={{ width: 170 }} /></div>
          <div className="col"><label htmlFor="u-mail">E-mail</label><input id="u-mail" className="fld" type="email" autoComplete="off" placeholder="prenom.nom@…" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: 230 }} /></div>
          <div className="col"><label htmlFor="u-role">Accès</label><select id="u-role" className="fld" value={role} onChange={(e) => setRole(e.target.value as 'tf' | 'admin')}><option value="tf">Utilisateur TF</option><option value="admin">Admin</option></select></div>
          <div className="col">
            <label htmlFor="u-mdp">Mot de passe provisoire</label>
            <div className="row" style={{ gap: 6 }}>
              <input id="u-mdp" className="fld" type="text" autoComplete="new-password" spellCheck={false} placeholder={`${MDP_MIN} caractères min.`} value={mdp} onChange={(e) => setMdp(e.target.value)} style={{ width: 200, fontFamily: 'monospace' }} />
              <button type="button" className="btn" onClick={() => setMdp(genererMotDePasse())}>Générer</button>
            </div>
          </div>
          <button className="btn primaire" onClick={ajouter}>Ajouter</button>
        </div>
        {affiche && (
          <div className="mdp-provisoire" role="status">
            <span>Mot de passe provisoire de <b>{affiche.nom}</b> ({affiche.email}) :</span>
            <code>{affiche.mdp}</code>
            <button className="btn" onClick={copier}>{copie ? 'Copié ✓' : 'Copier'}</button>
            <button className="btn gris" onClick={() => setAffiche(null)}>J'ai transmis le mot de passe</button>
            <span className="muted" style={{ flexBasis: '100%', fontSize: 13 }}>Affiché une seule fois : il ne sera plus visible après fermeture ou rechargement. Transmettez-le de vive voix ou par SMS plutôt que par e-mail.</span>
          </div>
        )}
        {msg && <p className={msg.ok ? 'msg' : 'msg err'}>{msg.texte}</p>}
        <div className="tableau">
          <table style={{ minWidth: 900 }}>
            <thead><tr><th>Utilisateur</th><th>E-mail</th><th>Accès</th><th>État</th><th /></tr></thead>
            <tbody>
              {d.utilisateurs.map((u) => {
                const moi = u.id === d.moi.id;
                return (
                  <tr key={u.id} style={u.actif ? undefined : { opacity: 0.6 }}>
                    <td style={{ fontWeight: 700 }}>{u.nom}{moi ? ' (vous)' : ''}</td>
                    <td style={{ color: 'var(--texte2)' }}>{u.email}</td>
                    <td>
                      <select className="fld" aria-label={`Accès de ${u.nom}`} value={u.role} disabled={moi} title={moi ? 'Vous ne pouvez pas modifier votre propre accès.' : undefined}
                        onChange={(e) => faire({ action: 'role_utilisateur', id: u.id, role: e.target.value }, `${u.nom} passe en accès ${e.target.value === 'admin' ? 'admin' : 'utilisateur TF'}.`)}>
                        <option value="admin">Admin</option><option value="tf">Utilisateur TF</option>
                      </select>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {!u.actif ? <span className="pill">Désactivé</span>
                        : u.provisoire ? <span className="pill marque" title="Doit choisir son mot de passe à la prochaine connexion">Mot de passe provisoire</span>
                        : <span style={{ color: 'var(--vert)', fontWeight: 700 }}>Actif</span>}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {moi ? <a className="btn" href="/compte" style={{ minHeight: 34 }}>Mon compte</a> : <>
                        <button className="btn" style={{ minHeight: 34 }} onClick={() => reinitialiser(u)}>Nouveau mot de passe provisoire</button>
                        <button className="btn" style={{ minHeight: 34, marginLeft: 6 }}
                          onClick={() => (u.actif ? window.confirm(`Désactiver le compte de ${u.nom} ?\nIl ne pourra plus se connecter et ses sessions en cours seront refusées.`) : true) && faire({ action: 'activer_utilisateur', id: u.id, actif: !u.actif })}>
                          {u.actif ? 'Désactiver' : 'Réactiver'}
                        </button>
                        <button className="btn" style={{ minHeight: 34, marginLeft: 6, borderColor: 'var(--line)', color: 'var(--danger)' }} onClick={() => window.confirm(`Retirer définitivement l'accès de ${u.nom} ?`) && faire({ action: 'retirer_utilisateur', id: u.id })}>Retirer</button>
                      </>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
