'use client';
import { useMemo, useState } from 'react';
import type { Ctx } from './types';
import { frToIso, isoToFr, jourComplet, jourCourt } from '@/lib/format';

export default function Consulter({ d, admin, action }: Ctx) {
  const actifs = d.navires.filter((n) => n.statut === 'actif');
  const [nav, setNav] = useState<string>(actifs.length ? String(actifs[actifs.length - 1].id) : 'all');
  const [jour, setJour] = useState('all');
  const [cren, setCren] = useState('all');
  const [recherche, setRecherche] = useState('');
  const [edit, setEdit] = useState<{ id: number; qty: string; date: string; cren: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null);

  // Solde par référence (navire + CIP) : mis à dispo - réservé
  const { mad, resa } = useMemo(() => {
    const mad = new Map<string, number>(), resa = new Map<string, number>();
    d.dispos.forEach((x) => mad.set(`${x.navire_id}|${x.cip}`, (mad.get(`${x.navire_id}|${x.cip}`) ?? 0) + x.quantite));
    d.lignes.forEach((l) => resa.set(`${l.navire_id}|${l.cip}`, (resa.get(`${l.navire_id}|${l.cip}`) ?? 0) + l.quantite));
    return { mad, resa };
  }, [d.dispos, d.lignes]);

  const jours = Array.from(new Set(d.dispos.filter((x) => nav === 'all' || x.navire_id === Number(nav)).map((x) => x.jour))).sort();
  const q = recherche.trim().toLowerCase();
  const liste = d.dispos.filter((x) => (nav === 'all' || x.navire_id === Number(nav)) && (jour === 'all' || x.jour === jour) && (cren === 'all' || x.creneau === cren) &&
    (!q || String(x.cip).startsWith(q) || x.libelle.toLowerCase().includes(q)));
  const nomNav = (id: number) => d.navires.find((n) => n.id === id)?.nom ?? '';

  const parts: string[] = [];
  if (nav !== 'all') parts.push(nomNav(Number(nav)));
  if (jour !== 'all') parts.push(jourComplet(jour));
  if (cren !== 'all') parts.push(cren);
  if (q) parts.push(`« ${recherche.trim()} »`);

  async function enregistrer() {
    if (!edit) return;
    const iso = frToIso(edit.date);
    if (!/^\d+$/.test(edit.qty) || Number(edit.qty) <= 0) { setMsg({ ok: false, texte: 'Quantité invalide.' }); return; }
    if (!iso) { setMsg({ ok: false, texte: 'Date invalide : utilisez jj/mm/aaaa.' }); return; }
    const x = d.dispos.find((y) => y.id === edit.id)!;
    const k = `${x.navire_id}|${x.cip}`, reste = (mad.get(k) ?? 0) - x.quantite + Number(edit.qty) - (resa.get(k) ?? 0);
    const r = await action({ action: 'modifier_dispo', id: edit.id, quantite: Number(edit.qty), jour: iso, creneau: edit.cren });
    if (!r.ok) { setMsg({ ok: false, texte: r.message ?? 'Modification refusée.' }); return; }
    setEdit(null);
    setMsg({ ok: reste >= 0, texte: `Ligne ${x.cip} modifiée : ${edit.qty} pal. le ${jourCourt(iso)} ${edit.cren}. Visible aussitôt sur les pages des mûrisseries.${reste < 0 ? ` Attention : réservations supérieures aux dispos de ${-reste} pal. sur cette référence.` : ''}` });
  }
  async function supprimer(id: number) {
    const x = d.dispos.find((y) => y.id === id)!;
    if (!window.confirm(`Supprimer la ligne ${x.cip} du ${jourCourt(x.jour)} ${x.creneau} (${x.quantite} pal.) ?`)) return;
    const k = `${x.navire_id}|${x.cip}`, reste = (mad.get(k) ?? 0) - x.quantite - (resa.get(k) ?? 0);
    const r = await action({ action: 'supprimer_dispo', id });
    setMsg(r.ok ? { ok: reste >= 0, texte: `Ligne ${x.cip} du ${jourCourt(x.jour)} supprimée.${reste < 0 ? ` Attention : les réservations de cette référence dépassent désormais les dispos de ${-reste} pal.` : ''}` } : { ok: false, texte: r.message ?? 'Suppression refusée.' });
  }

  return (
    <section className="card">
      <div className="col" style={{ gap: 4 }}>
        <h2>{admin ? 'Consulter et modifier les dispos' : 'Consulter les dispos'}</h2>
        <p className="muted">{admin ? 'Toutes les lignes publiées, telles que les mûrisseries les voient. Une modification ou une suppression est visible aussitôt sur leurs pages.' : 'Toutes les lignes publiées, telles que les mûrisseries les voient. Lecture seule.'}</p>
      </div>
      <div className="row">
        <div className="col" style={{ flex: '1 1 240px' }}>
          <label htmlFor="v-nav">Navire</label>
          <select id="v-nav" className="fld" value={nav} onChange={(e) => { setNav(e.target.value); setJour('all'); setEdit(null); }}>
            <option value="all">Tous les navires</option>
            {actifs.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
          </select>
        </div>
        <div className="col" style={{ flex: '1 1 170px' }}>
          <label htmlFor="v-jour">Date de mise à dispo</label>
          <select id="v-jour" className="fld" value={jour} onChange={(e) => { setJour(e.target.value); setEdit(null); }}>
            <option value="all">Toutes les dates</option>
            {jours.map((j) => <option key={j} value={j}>{jourComplet(j)}</option>)}
          </select>
        </div>
        <div className="col" style={{ flex: '0 1 140px' }}>
          <label htmlFor="v-cren">Créneau</label>
          <select id="v-cren" className="fld" value={cren} onChange={(e) => setCren(e.target.value)}><option value="all">Tous</option><option value="AM">AM</option><option value="PM">PM</option></select>
        </div>
        <div className="col" style={{ flex: '1 1 220px' }}>
          <label htmlFor="v-q">Rechercher</label>
          <input id="v-q" className="fld" type="search" placeholder="CIP ou descriptif" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        </div>
      </div>
      <div className="recap">
        <span className="filtres">{parts.length ? `Filtres : ${parts.join(' · ')}` : 'Sans filtre : toutes les dispos publiées'}</span>
        <span><strong>{liste.length}</strong> lignes</span>
        <span><strong>{liste.reduce((a, x) => a + x.quantite, 0)}</strong> palettes mises à dispo</span>
      </div>
      {msg && <p className={msg.ok ? 'msg' : 'msg err'}>{msg.texte}</p>}
      <div className="tableau haut">
        <table style={{ minWidth: 1100 }}>
          <thead><tr><th>Navire</th><th>Date</th><th>Créneau</th><th>CIP</th><th>Descriptif du GTIN</th><th className="num">Quantité</th><th>Solde de la réf.</th>{admin && <th />}</tr></thead>
          <tbody>
            {liste.map((x) => {
              const k = `${x.navire_id}|${x.cip}`, so = (mad.get(k) ?? 0) - (resa.get(k) ?? 0), r = resa.get(k) ?? 0;
              const ed = edit?.id === x.id;
              return (
                <tr key={x.id} style={ed ? { background: 'var(--highlight)' } : undefined}>
                  <td style={{ whiteSpace: 'nowrap' }}>{nomNav(x.navire_id)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{ed ? <input className="fld" aria-label="Date" style={{ width: 120 }} value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /> : jourComplet(x.jour)}</td>
                  <td>{ed ? <select className="fld" aria-label="Créneau" value={edit.cren} onChange={(e) => setEdit({ ...edit, cren: e.target.value })}><option value="AM">AM</option><option value="PM">PM</option></select> : x.creneau}</td>
                  <td style={{ fontWeight: 700 }}>{x.cip}</td>
                  <td>{x.libelle}</td>
                  <td className="num" style={{ fontWeight: 600 }}>{ed ? <input className="fld" inputMode="numeric" aria-label="Quantité" style={{ width: 80, textAlign: 'right' }} value={edit.qty} onChange={(e) => setEdit({ ...edit, qty: e.target.value })} /> : x.quantite}</td>
                  <td><span className={`pill ${so < 0 ? 'err' : so > 0 ? 'ok' : 'neutre'}`}>{so} pal.{r ? ` (${r} rés.)` : ''}</span></td>
                  {admin && (
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {ed ? (
                        <><button className="pastille" style={{ background: 'var(--vert)', color: '#fff' }} onClick={enregistrer}>Enregistrer</button> <button className="pastille" style={{ background: '#fff', borderColor: 'var(--champ)', color: 'var(--texte2)' }} onClick={() => setEdit(null)}>Annuler</button></>
                      ) : (
                        <><button className="pastille" onClick={() => { setMsg(null); setEdit({ id: x.id, qty: String(x.quantite), date: isoToFr(x.jour), cren: x.creneau }); }}>Modifier</button> <button className="pastille rouge" onClick={() => supprimer(x.id)}>Supprimer</button></>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!liste.length && <p className="muted" style={{ fontSize: 14 }}>Aucune ligne pour cette sélection.</p>}
    </section>
  );
}
