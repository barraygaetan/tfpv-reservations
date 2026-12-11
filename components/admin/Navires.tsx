'use client';
import { useState } from 'react';
import type { Ctx } from './types';
import { frToIso, heureLimite, jourComplet, jourCourt } from '@/lib/format';

export default function Navires({ d, action }: Ctx) {
  const [nouveau, setNouveau] = useState('');
  const [msgNav, setMsgNav] = useState<{ ok: boolean; texte: string } | null>(null);
  const [cutoff, setCutoff] = useState(d.params.cutoff);
  const [msgCal, setMsgCal] = useState<{ ok: boolean; texte: string } | null>(null);
  const [exDate, setExDate] = useState('');
  const [exType, setExType] = useState<'ouvert' | 'ferme'>('ouvert');
  const [cloture, setCloture] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [msgClo, setMsgClo] = useState<{ ok: boolean; texte: string } | null>(null);
  const actifs = d.navires.filter((n) => n.statut === 'actif');
  const choisi = actifs.find((n) => String(n.id) === cloture);

  async function ajouterException() {
    const iso = frToIso(exDate);
    if (!iso) { setMsgCal({ ok: false, texte: 'Date invalide : utilisez jj/mm/aaaa.' }); return; }
    const r = await action({ action: 'ajouter_exception', jour: iso, type: exType });
    setMsgCal({ ok: r.ok, texte: r.ok ? `${jourComplet(iso)} ${exType === 'ouvert' ? 'ouvert aux chargements' : 'fermé aux chargements'}.` : r.message ?? 'Refusé.' });
    if (r.ok) setExDate('');
  }
  async function cloturer() {
    if (!choisi) return;
    if (!window.confirm(`Clôturer ${choisi.nom} ? Ses dispos et ses lignes de réservation seront supprimées pour tous les sites.`)) return;
    const r = await action({ action: 'cloturer_navire', id: choisi.id, confirmation });
    setMsgClo({ ok: r.ok, texte: r.ok ? `${choisi.nom} clôturé : dispos et ${r.lignes} lignes de réservation supprimées sur toutes les pages.` : r.message ?? 'Clôture refusée.' });
    if (r.ok) { setCloture(''); setConfirmation(''); }
  }

  return (
    <>
      <section className="card">
        <div className="entre">
          <h2>Navires</h2>
          <div className="row" style={{ gap: 8 }}>
            <div className="col"><label htmlFor="n-new">Nouveau navire (avec la semaine)</label><input id="n-new" className="fld" placeholder="ex. GHANA EXPRESS SEM 51" value={nouveau} onChange={(e) => setNouveau(e.target.value)} style={{ width: 260 }} /></div>
            <button className="btn primaire" onClick={async () => { const r = await action({ action: 'ajouter_navire', nom: nouveau }); setMsgNav({ ok: r.ok, texte: r.message ?? '' }); if (r.ok) setNouveau(''); }}>Ajouter</button>
          </div>
        </div>
        <div className="tableau">
          <table style={{ minWidth: 860 }}>
            <thead><tr><th>Navire</th><th>Statut</th><th className="num">Références</th><th className="num">Quantités disponibles</th><th className="num">Quantités réservées</th><th className="num">Solde</th><th>% réservé</th></tr></thead>
            <tbody>
              {d.navires.map((n) => {
                const clos = n.statut === 'cloture', dispo = n.disponible ?? 0, resa = n.reserve ?? 0, pct = dispo ? Math.round((resa * 1000) / dispo) / 10 : 0;
                return (
                  <tr key={n.id} style={clos ? { color: 'var(--gris)' } : undefined}>
                    <td style={{ fontWeight: 700 }}>{n.nom}</td>
                    <td><span className={`pill ${clos ? 'neutre' : dispo ? 'ok' : 'attente'}`}>{clos ? 'Clôturé' : dispo ? 'Actif' : 'Sans dispos'}</span></td>
                    <td className="num">{clos ? '—' : n.references}</td>
                    <td className="num">{clos ? '—' : `${dispo} pal.`}</td>
                    <td className="num">{clos ? '—' : `${resa} pal.`}</td>
                    <td className="num" style={{ fontWeight: 700 }}>{clos ? '—' : `${dispo - resa} pal.`}</td>
                    <td>{clos ? '—' : (
                      <div className="row" style={{ alignItems: 'center', gap: 8, flexWrap: 'nowrap' }}>
                        <div style={{ width: 90, height: 8, background: 'var(--ligne)', borderRadius: 99 }}><div style={{ height: 8, borderRadius: 99, background: 'var(--vert)', width: `${Math.min(100, pct)}%` }} /></div>
                        <span style={{ fontWeight: 600 }}>{String(pct).replace('.', ',')} %</span>
                      </div>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {msgNav && <p className={msgNav.ok ? 'msg' : 'msg err'}>{msgNav.texte}</p>}
      </section>

      <section className="card">
        <h2>Cut-off et calendrier</h2>
        <div className="row" style={{ gap: 24, alignItems: 'flex-start' }}>
          <div className="col" style={{ flex: '1 1 360px', gap: 14 }}>
            <div className="row">
              <div className="col"><label htmlFor="n-cut">Heure de cut-off</label><input id="n-cut" className="fld" value={cutoff} onChange={(e) => setCutoff(e.target.value)} style={{ width: 100 }} /></div>
              <button className="btn" onClick={async () => { const r = await action({ action: 'cutoff', heure: cutoff }); setMsgCal({ ok: r.ok, texte: r.message ?? '' }); }}>Enregistrer</button>
            </div>
            <p className="muted">Les créneaux d'un jour ferment le dernier jour ouvré précédent à cette heure. Ouvrés : lundi à vendredi, plus les samedis ouverts ci-dessous. Le lundi ferme donc le vendredi.</p>
            <div className="col" style={{ gap: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 700 }}>Exceptions au calendrier</span>
              <div className="row" style={{ gap: 8 }}>
                <input className="fld" aria-label="Date de l'exception" placeholder="jj/mm/aaaa" value={exDate} onChange={(e) => setExDate(e.target.value)} style={{ width: 130 }} />
                <select className="fld" aria-label="Type d'exception" value={exType} onChange={(e) => setExType(e.target.value as 'ouvert' | 'ferme')}><option value="ouvert">Samedi ouvert</option><option value="ferme">Jour fermé (férié)</option></select>
                <button className="btn" onClick={ajouterException}>Ajouter</button>
              </div>
              {d.exceptions.map((x) => (
                <div key={x.jour} className="entre" style={{ alignItems: 'center', padding: '8px 12px', border: '1px solid var(--bord)', borderRadius: 10 }}>
                  <span><strong>{jourComplet(x.jour)}</strong> · {x.type === 'ouvert' ? 'Samedi ouvert' : 'Jour fermé'}</span>
                  <button className="btn" style={{ minHeight: 30, fontSize: 12, borderColor: 'var(--champ)', color: 'var(--rouge)' }} onClick={() => action({ action: 'retirer_exception', jour: x.jour })}>Retirer</button>
                </div>
              ))}
              {msgCal && <p className={msgCal.ok ? 'msg' : 'msg err'}>{msgCal.texte}</p>}
            </div>
          </div>
          <div className="col" style={{ flex: '1 1 420px', gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 700 }}>Aperçu des 12 prochains jours</span>
            <div className="tableau">
              <table>
                <thead><tr><th>Jour de chargement</th><th>Réservations ouvertes jusqu'au</th></tr></thead>
                <tbody>
                  {d.calendrier.map((c) => {
                    const ex = d.exceptions.find((x) => x.jour === c.jour);
                    return (
                      <tr key={c.jour} style={!c.ouvre ? { color: 'var(--muted-min)', background: 'var(--ground)' } : ex ? { background: 'var(--highlight)' } : undefined}>
                        <td style={{ fontWeight: 600 }}>{jourCourt(c.jour)}{ex ? (ex.type === 'ouvert' ? ' · samedi ouvert' : ' · fermé') : ''}</td>
                        <td>{!c.ouvre ? 'Pas de chargement' : `${heureLimite(c.limite)}${c.verrouille ? ' (clos)' : ''}`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="card danger">
        <h2 style={{ color: 'var(--danger)' }}>Clôturer un navire</h2>
        <p style={{ margin: 0, fontSize: 14, color: '#5A3A2C' }}>Supprime les dispos du navire et toutes ses lignes de réservation, sur les pages de toutes les mûrisseries. Les autres navires ne sont pas touchés. Action irréversible.</p>
        <div className="row">
          <div className="col" style={{ flex: '1 1 260px' }}>
            <label htmlFor="n-sel">Navire à clôturer</label>
            <select id="n-sel" className="fld" value={cloture} onChange={(e) => { setCloture(e.target.value); setConfirmation(''); setMsgClo(null); }}>
              <option value="">Choisir…</option>
              {actifs.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
            </select>
          </div>
          <div className="col" style={{ flex: '1 1 300px' }}>
            <label htmlFor="n-conf">Retapez le nom exact du navire</label>
            <input id="n-conf" className="fld" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} style={{ borderColor: '#D9A08A' }} />
          </div>
          <button className="btn danger" disabled={!choisi || confirmation.trim() !== choisi.nom} onClick={cloturer}>Clôturer</button>
        </div>
        {msgClo && <p className={msgClo.ok ? 'msg' : 'msg err'} style={{ color: msgClo.ok ? 'var(--danger)' : undefined }}>{msgClo.texte}</p>}
      </section>
    </>
  );
}
