'use client';
import { useMemo, useState } from 'react';
import type { Ctx } from './types';
import { telecharger } from './types';
import { creneauLabel, heureLimite, jourComplet, jourLong, plural } from '@/lib/format';
import type { LigneOrdre } from '@/lib/types';

type Periode = 'avenir' | 'historique' | 'tout';

export default function Ordres({ d, admin, action }: Ctx) {
  const [nav, setNav] = useState('all');
  const [dest, setDest] = useState('all');
  const [jour, setJour] = useState('all');
  const [periode, setPeriode] = useState<Periode>('avenir');
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null);
  const today = d.params.aujourdhui;

  const jours = useMemo(() => Array.from(new Set(d.lignes.map((l) => l.jour))).sort(), [d.lignes]);
  const filtrees = d.lignes.filter((l) =>
    (nav === 'all' || l.navire_id === Number(nav)) && (dest === 'all' || l.destinataire_id === Number(dest)) && (jour === 'all' || l.jour === jour) &&
    (periode === 'tout' || (periode === 'avenir' ? l.jour >= today : l.jour < today)));

  const groupes = useMemo(() => {
    const parRang = new Map<number, Map<number, LigneOrdre[]>>();
    filtrees.forEach((l) => {
      if (!parRang.has(l.rang)) parRang.set(l.rang, new Map());
      const g = parRang.get(l.rang)!;
      if (!g.has(l.ordre_id)) g.set(l.ordre_id, []);
      g.get(l.ordre_id)!.push(l);
    });
    return Array.from(parRang.entries()).sort((a, b) => (periode === 'historique' ? b[0] - a[0] : a[0] - b[0]));
  }, [filtrees, periode]);
  const nbCamions = new Set(filtrees.map((l) => l.ordre_id)).size;
  const nbPal = filtrees.reduce((a, l) => a + l.quantite, 0);

  const parts: string[] = [];
  if (nav !== 'all') parts.push(d.navires.find((n) => n.id === Number(nav))?.nom ?? '');
  if (dest !== 'all') parts.push(d.destinataires.find((x) => x.id === Number(dest))?.nom ?? '');
  if (jour !== 'all') parts.push(jourComplet(jour));
  const periodeLabel = { avenir: 'à venir', historique: 'historique', tout: 'toutes dates' }[periode];

  async function exporter() {
    const q = new URLSearchParams({ periode });
    if (nav !== 'all') q.set('navire', nav);
    if (dest !== 'all') q.set('destinataire', dest);
    if (jour !== 'all') q.set('jour', jour);
    const r = await fetch(`/api/admin/export/ordres?${q}`);
    if (r.ok) telecharger(await r.blob(), `ordres_de_chargement_${today}.xlsx`);
    else setMsg({ ok: false, texte: 'Export impossible.' });
  }
  async function annuler(id: number, ref: string, client: string) {
    if (!window.confirm(`Annuler l'ordre ${ref} (${client}) ?`)) return;
    const r = await action({ action: 'annuler_ordre', id });
    setMsg(r.ok ? { ok: true, texte: `Ordre ${ref} (${client}) annulé.` } : { ok: false, texte: r.message ?? 'Annulation refusée.' });
  }

  return (
    <section className="card">
      <div className="row">
        <div className="col" style={{ flex: '1 1 220px' }}>
          <label htmlFor="o-nav">Navire</label>
          <select id="o-nav" className="fld" value={nav} onChange={(e) => setNav(e.target.value)}>
            <option value="all">Tous les navires</option>
            {d.navires.map((n) => <option key={n.id} value={n.id}>{n.nom}{n.statut === 'cloture' ? ' (clôturé)' : ''}</option>)}
          </select>
        </div>
        <div className="col" style={{ flex: '1 1 200px' }}>
          <label htmlFor="o-cli">Mûrisserie</label>
          <select id="o-cli" className="fld" value={dest} onChange={(e) => setDest(e.target.value)}>
            <option value="all">Toutes les mûrisseries</option>
            {d.destinataires.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
        </div>
        <div className="col" style={{ flex: '1 1 170px' }}>
          <label htmlFor="o-jour">Jour</label>
          <select id="o-jour" className="fld" value={jour} onChange={(e) => setJour(e.target.value)}>
            <option value="all">Tous les jours</option>
            {jours.map((j) => <option key={j} value={j}>{jourComplet(j)}</option>)}
          </select>
        </div>
        <div role="group" aria-label="Période" className="row" style={{ gap: 6 }}>
          {(['avenir', 'historique', 'tout'] as Periode[]).map((p) => <button key={p} className="choix" aria-pressed={periode === p} onClick={() => setPeriode(p)}>{{ avenir: 'À venir', historique: 'Historique', tout: 'Tout' }[p]}</button>)}
        </div>
        <button className="btn primaire" onClick={exporter}>Exporter .xlsx</button>
      </div>
      <div className="recap">
        <span className="filtres">{parts.length ? `Filtres : ${parts.join(' · ')} · ${periodeLabel}` : `Sans filtre : toutes les réservations (${periodeLabel})`}</span>
        <span><strong>{nbCamions}</strong> camions prévus</span>
        <span><strong>{nbPal}</strong> palettes</span>
      </div>
      {msg && <p className={msg.ok ? 'msg' : 'msg err'}>{msg.texte}</p>}
      {!groupes.length && <p className="muted" style={{ fontSize: 14 }}>Aucun ordre de chargement pour cette sélection.</p>}
      {groupes.map(([rg, ordres]) => {
        const premier = Array.from(ordres.values())[0][0];
        const etat = d.etats[premier.jour];
        const tot = Array.from(ordres.values()).flat().reduce((a, l) => a + l.quantite, 0);
        const sites = new Set(Array.from(ordres.values()).map((ls) => ls[0].destinataire)).size;
        const liste = Array.from(ordres.values()).sort((a, b) => (a[0].destinataire + a[0].reference).localeCompare(b[0].destinataire + b[0].reference));
        return (
          <div key={rg} className="groupe">
            <div className="tete">
              <div className="row" style={{ alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{jourLong(premier.jour)} — {creneauLabel(premier.creneau)}</span>
                <span className={`pill ${etat?.passe ? 'neutre' : etat?.verrouille ? 'err' : 'ok'}`}>{etat?.passe ? 'Passé' : etat?.verrouille ? 'Clos' : `Ouvert jusqu'au ${heureLimite(etat?.limite ?? '')}`}</span>
              </div>
              <span style={{ fontSize: 13, color: 'var(--texte2)' }}>{plural(liste.length, 'camion')} · {plural(sites, 'site')} · {tot} pal.</span>
            </div>
            {liste.map((ls) => (
              <div key={ls[0].ordre_id} className="camion">
                <div className="id"><span style={{ fontSize: 14, fontWeight: 700 }}>{ls[0].destinataire}</span><span style={{ fontSize: 13, color: 'var(--texte2)' }}>{ls[0].reference}</span></div>
                <div className="lignes">
                  {ls.map((l) => <div key={l.ligne_id} className="ligne"><span><span style={{ color: 'var(--muted)' }}>{l.navire}</span> · <strong>{l.cip}</strong> · {l.libelle}</span><span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{l.quantite} pal.</span></div>)}
                </div>
                <div className="actions">
                  <span className="chiffre" style={{ fontSize: 17, minWidth: 60, textAlign: 'right' }}>{ls.reduce((a, l) => a + l.quantite, 0)} pal.</span>
                  {admin && !etat?.passe && <button className="pastille rouge" onClick={() => annuler(ls[0].ordre_id, ls[0].reference, ls[0].destinataire)}>Annuler</button>}
                </div>
              </div>
            ))}
          </div>
        );
      })}
    </section>
  );
}
