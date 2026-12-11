'use client';
import { useMemo, useState } from 'react';
import type { Ctx } from './types';
import { telecharger } from './types';
import { jourComplet } from '@/lib/format';
import type { LigneOrdre } from '@/lib/types';

type Champ = 'navire' | 'jour' | 'creneau' | 'destinataire' | 'reference' | 'gtin';
type Valeur = 'pal' | 'ordres' | 'lignes';
const CHAMPS: Record<Champ, string> = { navire: 'Navire', jour: 'Jour', creneau: 'Créneau', destinataire: 'Mûrisserie', reference: 'Ordre de chargement', gtin: 'GTIN (CIP · descriptif)' };
const VALEURS: Record<Valeur, string> = { pal: 'Somme des palettes', ordres: "Nombre d'ordres de chargement", lignes: 'Nombre de lignes' };

interface Config { lignes: (Champ | '')[]; colonne: Champ | ''; valeur: Valeur; dest: string; nav: string; jour: string }

function cle(l: LigneOrdre, c: Champ): [string, string] {
  switch (c) {
    case 'navire': return [String(l.navire_id).padStart(4, '0'), l.navire];
    case 'jour': return [l.jour, jourComplet(l.jour)];
    case 'creneau': return [l.creneau, l.creneau];
    case 'destinataire': return [l.destinataire, l.destinataire];
    case 'reference': return [l.reference, l.reference];
    case 'gtin': return [String(l.cip).padStart(6, '0'), `${l.cip} · ${l.libelle}`];
  }
}
interface Agg { pal: number; ordres: Set<number>; n: number }
const agg = (): Agg => ({ pal: 0, ordres: new Set(), n: 0 });
const ajoute = (a: Agg, l: LigneOrdre) => { a.pal += l.quantite; a.ordres.add(l.ordre_id); a.n++; };

export default function Kpi({ d }: Ctx) {
  const prochainJour = useMemo(() => d.lignes.map((l) => l.jour).filter((j) => j >= d.params.aujourdhui).sort()[0] ?? d.params.aujourdhui, [d]);
  const PRESETS: { id: string; label: string; config: Config }[] = [
    { id: 'dossier', label: 'Réservations par dossier puis GTIN', config: { lignes: ['navire', 'gtin', '', ''], colonne: '', valeur: 'pal', dest: 'all', nav: 'all', jour: 'all' } },
    { id: 'murisserie', label: 'Réservations par mûrisserie', config: { lignes: ['destinataire', 'jour', 'reference', 'gtin'], colonne: '', valeur: 'pal', dest: 'all', nav: 'all', jour: 'all' } },
    { id: 'jour', label: 'Chargements du jour par ordre', config: { lignes: ['destinataire', 'reference', 'gtin', ''], colonne: 'creneau', valeur: 'pal', dest: 'all', nav: 'all', jour: prochainJour } }
  ];
  const [preset, setPreset] = useState('dossier');
  const [cfg, setCfg] = useState<Config>(PRESETS[0].config);
  const [msg, setMsg] = useState('');
  const maj = (p: Partial<Config>, garderPreset = false) => { setCfg({ ...cfg, ...p }); if (!garderPreset) setPreset(''); };

  const jours = Array.from(new Set(d.lignes.map((l) => l.jour))).sort();
  if (cfg.jour !== 'all' && !jours.includes(cfg.jour)) jours.push(cfg.jour);

  const tableau = useMemo(() => {
    const rf = cfg.lignes.filter((c, i, a): c is Champ => !!c && a.indexOf(c) === i);
    const cf = cfg.colonne && !rf.includes(cfg.colonne) ? cfg.colonne : '';
    const recs = d.lignes.filter((l) => (cfg.dest === 'all' || l.destinataire_id === Number(cfg.dest)) && (cfg.nav === 'all' || l.navire_id === Number(cfg.nav)) && (cfg.jour === 'all' || l.jour === cfg.jour));
    const val = (a?: Agg) => (!a ? '' : cfg.valeur === 'pal' ? a.pal : cfg.valeur === 'ordres' ? a.ordres.size : a.n);
    const combos = new Map<string, { vals: [string, string][]; cells: Map<string, Agg>; total: Agg }>();
    const colonnes = new Map<string, string>();
    const total = agg(), totalCols = new Map<string, Agg>();
    recs.forEach((l) => {
      const vals = rf.map((c) => cle(l, c));
      const k = vals.map((v) => v[0]).join('¦');
      if (!combos.has(k)) combos.set(k, { vals, cells: new Map(), total: agg() });
      const c = combos.get(k)!;
      const [ck, cl] = cf ? cle(l, cf) : ['', ''];
      colonnes.set(ck, cl);
      if (!c.cells.has(ck)) c.cells.set(ck, agg());
      ajoute(c.cells.get(ck)!, l); ajoute(c.total, l); ajoute(total, l);
      if (!totalCols.has(ck)) totalCols.set(ck, agg());
      ajoute(totalCols.get(ck)!, l);
    });
    const cks = Array.from(colonnes.keys()).sort();
    const entete = [...(rf.length ? rf.map((c) => CHAMPS[c]) : ['']), ...(cf ? cks.map((k) => `${CHAMPS[cf]} : ${colonnes.get(k)}`) : []), cfg.valeur === 'pal' ? 'Total palettes' : cfg.valeur === 'ordres' ? 'Nb ordres' : 'Nb lignes'];
    const nbNum = (cf ? cks.length : 0) + 1;
    const valeurs = (cells: Map<string, Agg>, t: Agg) => [...(cf ? cks.map((k) => val(cells.get(k))) : []), val(t)];
    const lignes: { cellules: (string | number)[]; style: 'normal' | 'sous' | 'total' }[] = [];
    const tri = Array.from(combos.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
    let prev: (typeof tri)[number] | null = null, sous: Agg | null = null, sousCols = new Map<string, Agg>(), sousLabel = '';
    const fermer = () => { if (sous && rf.length > 1) lignes.push({ style: 'sous', cellules: [`Total ${sousLabel}`, ...Array(rf.length - 1).fill(''), ...valeurs(sousCols, sous)] }); };
    tri.forEach((c) => {
      if (!prev || prev.vals[0][0] !== c.vals[0][0]) { fermer(); sous = agg(); sousCols = new Map(); sousLabel = c.vals[0]?.[1] ?? ''; }
      let change = false;
      const cellules: (string | number)[] = c.vals.map((v, i) => { if (!prev || prev.vals[i][0] !== v[0]) change = true; return change ? v[1] : ''; });
      c.cells.forEach((a, k) => {
        const s = sousCols.get(k) ?? agg(); s.pal += a.pal; a.ordres.forEach((o) => s.ordres.add(o)); s.n += a.n; sousCols.set(k, s);
      });
      sous!.pal += c.total.pal; c.total.ordres.forEach((o) => sous!.ordres.add(o)); sous!.n += c.total.n;
      lignes.push({ style: 'normal', cellules: [...cellules, ...valeurs(c.cells, c.total)] });
      prev = c;
    });
    fermer();
    lignes.push({ style: 'total', cellules: ['Total général', ...Array(Math.max(rf.length, 1) - 1).fill(''), ...valeurs(totalCols, total)] });
    return { entete, lignes, nbNum };
  }, [d.lignes, cfg]);

  async function exporter() {
    const r = await fetch('/api/admin/export/kpi', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ titre: 'KPI', entete: tableau.entete, lignes: tableau.lignes.map((l) => l.cellules) }) });
    if (r.ok) { telecharger(await r.blob(), `kpi_reservations_${d.params.aujourdhui}.xlsx`); setMsg(''); } else setMsg('Export impossible.');
  }

  const nbCols = tableau.entete.length;
  return (
    <section className="card">
      <div className="entre">
        <div className="col" style={{ gap: 4 }}>
          <h2>KPI · tableau croisé des réservations</h2>
          <span className="muted">Choisissez un rapport type, puis ajustez lignes, colonnes, valeur et filtres.</span>
        </div>
        <button className="btn primaire" onClick={exporter}>Exporter .xlsx</button>
      </div>
      <div className="row" style={{ gap: 8 }}>
        {PRESETS.map((p) => <button key={p.id} className="choix" aria-pressed={preset === p.id} onClick={() => { setPreset(p.id); setCfg(p.config); }}>{p.label}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, padding: 14, background: 'var(--ground)', borderRadius: 12 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="col">
            <label htmlFor={`k-l${i}`}>Lignes · niveau {i + 1}</label>
            <select id={`k-l${i}`} className="fld" value={cfg.lignes[i]} onChange={(e) => { const l = [...cfg.lignes]; l[i] = e.target.value as Champ | ''; maj({ lignes: l }); }}>
              <option value="">—</option>
              {(Object.keys(CHAMPS) as Champ[]).map((c) => <option key={c} value={c}>{CHAMPS[c]}</option>)}
            </select>
          </div>
        ))}
        <div className="col">
          <label htmlFor="k-col">Colonnes</label>
          <select id="k-col" className="fld" value={cfg.colonne} onChange={(e) => maj({ colonne: e.target.value as Champ | '' })}>
            <option value="">—</option>
            {(Object.keys(CHAMPS) as Champ[]).map((c) => <option key={c} value={c}>{CHAMPS[c]}</option>)}
          </select>
        </div>
        <div className="col">
          <label htmlFor="k-val">Valeurs</label>
          <select id="k-val" className="fld" value={cfg.valeur} onChange={(e) => maj({ valeur: e.target.value as Valeur })}>
            {(Object.keys(VALEURS) as Valeur[]).map((v) => <option key={v} value={v}>{VALEURS[v]}</option>)}
          </select>
        </div>
        <div className="col">
          <label htmlFor="k-dest">Filtre mûrisserie</label>
          <select id="k-dest" className="fld" value={cfg.dest} onChange={(e) => maj({ dest: e.target.value }, true)}>
            <option value="all">Toutes</option>
            {d.destinataires.map((x) => <option key={x.id} value={x.id}>{x.nom}</option>)}
          </select>
        </div>
        <div className="col">
          <label htmlFor="k-nav">Filtre navire</label>
          <select id="k-nav" className="fld" value={cfg.nav} onChange={(e) => maj({ nav: e.target.value }, true)}>
            <option value="all">Tous</option>
            {d.navires.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
          </select>
        </div>
        <div className="col">
          <label htmlFor="k-jour">Filtre jour</label>
          <select id="k-jour" className="fld" value={cfg.jour} onChange={(e) => maj({ jour: e.target.value }, true)}>
            <option value="all">Tous les jours</option>
            {jours.sort().map((j) => <option key={j} value={j}>{jourComplet(j)}</option>)}
          </select>
        </div>
      </div>
      {msg && <p className="msg err">{msg}</p>}
      <div className="tableau haut">
        <table>
          <thead><tr>{tableau.entete.map((h, i) => <th key={i} className={i >= nbCols - tableau.nbNum ? 'num' : ''}>{h}</th>)}</tr></thead>
          <tbody>
            {tableau.lignes.map((l, r) => (
              <tr key={r} style={l.style === 'sous' ? { background: 'var(--vert-pale)', fontWeight: 700 } : l.style === 'total' ? { background: 'var(--encre)', color: '#fff', fontWeight: 700 } : undefined}>
                {l.cellules.map((c, i) => <td key={i} className={i >= nbCols - tableau.nbNum ? 'num' : ''} style={{ whiteSpace: 'nowrap', fontWeight: i === 0 ? 700 : undefined }}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
