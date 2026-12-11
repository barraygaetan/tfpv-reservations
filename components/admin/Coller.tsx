'use client';
import { useEffect, useState, type ClipboardEvent } from 'react';
import type { Ctx } from './types';
import { codeArticle, frToIso, plural } from '@/lib/format';

interface Ligne { id: number; nav: string; desig: string; qty: string; date: string; cren: string }
type Col = 'nav' | 'desig' | 'qty' | 'date' | 'cren';
const COLS: Col[] = ['nav', 'desig', 'qty', 'date', 'cren'];
let seq = 1;
const vide = (): Ligne => ({ id: seq++, nav: '', desig: '', qty: '', date: '', cren: '' });
const vides = (n: number) => Array.from({ length: n }, vide);

export default function Coller({ d, action, allerConsulter }: Ctx & { allerConsulter: () => void }) {
  const [grille, setGrille] = useState<Ligne[]>(() => vides(15));
  const [produits, setProduits] = useState<Record<string, [number, string]> | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; texte: string; voir?: boolean } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const navires = d.navires.filter((n) => n.statut === 'actif');

  useEffect(() => { fetch('/api/admin/produits').then((r) => r.json()).then((j) => setProduits(j.produits ?? {})); }, []);

  function valider(l: Ligne) {
    if (!l.desig.trim() && !l.qty.trim() && !l.nav && !l.date) return { etat: 'vide' as const };
    if (/^total/i.test(l.desig.trim())) return { etat: 'err' as const, texte: 'Ligne de total' };
    const p = produits?.[codeArticle(l.desig)];
    if (!p) return { etat: 'err' as const, texte: produits ? 'Non référencé' : '…' };
    const nav = navires.find((n) => n.nom === l.nav);
    if (!nav) return { etat: 'err' as const, texte: 'Navire manquant', cip: p[0] };
    if (!/^\s*\d+\s*$/.test(l.qty) || Number(l.qty) <= 0) return { etat: 'err' as const, texte: 'Quantité invalide', cip: p[0] };
    const iso = frToIso(l.date);
    if (!iso) return { etat: 'err' as const, texte: 'Date invalide', cip: p[0] };
    return { etat: 'ok' as const, texte: l.cren ? 'OK' : 'OK · AM par défaut', cip: p[0], ligne: { navire_id: nav.id, cip: p[0], jour: iso, creneau: l.cren === 'PM' ? 'PM' : 'AM', quantite: Number(l.qty), designation: l.desig.trim() } };
  }
  const resultats = grille.map(valider);
  const valides = resultats.filter((r) => r.etat === 'ok');
  const nbErr = resultats.filter((r) => r.etat === 'err').length;
  const nbRemplies = resultats.filter((r) => r.etat !== 'vide').length;
  const palOk = valides.reduce((a, r) => a + (r.ligne?.quantite ?? 0), 0);

  const maj = (i: number, col: Col, v: string) => { setMsg(null); setGrille((g) => g.map((l, k) => (k === i ? { ...l, [col]: v } : l))); };

  function coller(i: number, c: number) {
    return (e: ClipboardEvent) => {
      const txt = e.clipboardData.getData('text/plain');
      if (!/[\t\n]/.test(txt.replace(/\r?\n$/, ''))) return;
      e.preventDefault();
      const lignes = txt.replace(/\r/g, '').replace(/\n$/, '').split('\n');
      setGrille((g0) => {
        const g = g0.map((l) => ({ ...l }));
        lignes.forEach((ln, li) => {
          const ri = i + li;
          while (g.length <= ri) g.push(vide());
          ln.split('\t').forEach((val, ci) => {
            const col = COLS[c + ci];
            if (!col) return;
            let v = val.trim();
            if (col === 'nav') v = navires.find((n) => n.nom.toUpperCase() === v.toUpperCase())?.nom ?? '';
            if (col === 'cren') v = /pm/i.test(v) ? 'PM' : /am/i.test(v) ? 'AM' : '';
            g[ri][col] = v;
          });
        });
        while (g.filter((l) => !l.desig && !l.qty).length < 3) g.push(vide());
        return g;
      });
      setMsg(null);
    };
  }

  function recopier(i: number, col: Col) {
    const v = grille[i][col];
    if (!v) { setMsg({ ok: false, texte: 'Renseignez d\'abord cette cellule.' }); return; }
    let n = 0;
    const g = grille.map((l) => ({ ...l }));
    for (let j = i + 1; j < g.length; j++) {
      if (g[j][col]) break;
      if (!g[j].desig && !g[j].qty) continue;
      g[j][col] = v; n++;
    }
    setGrille(g);
    setMsg({ ok: true, texte: `${plural(n, 'cellule recopiée', 'cellules recopiées')}.` });
  }

  async function publier() {
    if (!valides.length) { setMsg({ ok: false, texte: 'Aucune ligne valide à publier.' }); return; }
    setEnvoi(true);
    const r = await action({ action: 'publier_dispos', lignes: valides.map((v) => v.ligne) });
    setEnvoi(false);
    if (!r.ok) { setMsg({ ok: false, texte: r.message ?? 'Publication refusée.' }); return; }
    const garder = grille.filter((_, k) => resultats[k].etat === 'err');
    while (garder.filter((l) => !l.desig && !l.qty).length < 10) garder.push(vide());
    setGrille(garder);
    setMsg({ ok: true, voir: true, texte: `${plural(valides.length, 'ligne publiée', 'lignes publiées')} (${palOk} pal.) : visibles sur les pages de toutes les mûrisseries.${nbErr ? ` ${plural(nbErr, 'ligne reste', 'lignes restent')} à corriger.` : ''}` });
  }

  const pillClasse = (e: string) => (e === 'ok' ? 'ok' : e === 'err' ? 'err' : 'neutre');
  return (
    <section className="card">
      <div className="entre">
        <div className="col" style={{ gap: 4, flex: '1 1 520px' }}>
          <h2>Coller les dispos</h2>
          <p className="muted">Copiez les colonnes Article et Total d'un onglet de l'extraction, cliquez dans une cellule de la colonne B et collez (Ctrl+V). Choisissez le navire, tapez la date, choisissez le créneau sur la première ligne, puis recopiez vers le bas avec ⤓. Recommencez avec l'onglet suivant sous les lignes déjà collées. Sans précision, le créneau est AM.</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" onClick={() => setGrille((g) => [...g, ...vides(10)])}>+ 10 lignes</button>
          <button className="btn gris" onClick={() => { setGrille(vides(15)); setMsg({ ok: true, texte: 'Tableau vidé.' }); }}>Vider le tableau</button>
        </div>
      </div>
      {!navires.length && <p className="msg err">Aucun navire actif : ajoutez-en un dans « Navires et paramètres ».</p>}
      <div className="tableau haut" style={{ borderColor: 'var(--line-table)', borderRadius: 8 }}>
        <table className="grille" style={{ minWidth: 1120 }}>
          <thead><tr><th style={{ width: 36 }} /><th>A · Navire</th><th>B · Descriptif du GTIN</th><th style={{ width: 90 }}>C · Quantité</th><th style={{ width: 130 }}>D · Date</th><th style={{ width: 100 }}>E · Créneau</th><th style={{ width: 70, background: 'var(--line-row)' }}>CIP</th><th style={{ width: 170, background: 'var(--line-row)' }}>Contrôle</th><th style={{ width: 34 }} /></tr></thead>
          <tbody>
            {grille.map((l, i) => {
              const r = resultats[i];
              return (
                <tr key={l.id} style={r.etat === 'err' ? { background: 'var(--danger-tint)' } : undefined}>
                  <td style={{ textAlign: 'center', color: 'var(--gris)', background: 'var(--th-bg)', fontSize: 12 }}>{i + 1}</td>
                  <td style={{ width: 270 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, paddingRight: 4 }}>
                      <select className="cellule" aria-label="Navire" value={l.nav} onChange={(e) => maj(i, 'nav', e.target.value)} onPaste={coller(i, 0)}>
                        <option value="" />
                        {navires.map((n) => <option key={n.id} value={n.nom}>{n.nom}</option>)}
                      </select>
                      <button className="recopie" title="Recopier vers le bas" aria-label="Recopier le navire vers le bas" onClick={() => recopier(i, 'nav')}>⤓</button>
                    </div>
                  </td>
                  <td><input className="cellule" aria-label="Descriptif du GTIN" value={l.desig} onChange={(e) => maj(i, 'desig', e.target.value)} onPaste={coller(i, 1)} /></td>
                  <td><input className="cellule" inputMode="numeric" aria-label="Quantité" style={{ textAlign: 'right' }} value={l.qty} onChange={(e) => maj(i, 'qty', e.target.value)} onPaste={coller(i, 2)} /></td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, paddingRight: 4 }}>
                      <input className="cellule" placeholder="jj/mm/aaaa" aria-label="Date" value={l.date} onChange={(e) => maj(i, 'date', e.target.value)} onPaste={coller(i, 3)} />
                      <button className="recopie" title="Recopier vers le bas" aria-label="Recopier la date vers le bas" onClick={() => recopier(i, 'date')}>⤓</button>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, paddingRight: 4 }}>
                      <select className="cellule" aria-label="Créneau" value={l.cren} onChange={(e) => maj(i, 'cren', e.target.value)}><option value="" /><option value="AM">AM</option><option value="PM">PM</option></select>
                      <button className="recopie" title="Recopier vers le bas" aria-label="Recopier le créneau vers le bas" onClick={() => recopier(i, 'cren')}>⤓</button>
                    </div>
                  </td>
                  <td className="calcule" style={{ fontWeight: 700 }}>{'cip' in r ? r.cip : ''}</td>
                  <td className="calcule">{r.etat !== 'vide' && <span className={`pill ${pillClasse(r.etat)}`}>{r.texte}</span>}</td>
                  <td style={{ textAlign: 'center' }}><button aria-label="Supprimer la ligne" onClick={() => setGrille((g) => g.filter((x) => x.id !== l.id))} style={{ width: 26, height: 26, border: 0, background: 'transparent', color: 'var(--rouge)', fontSize: 16 }}>×</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="entre" style={{ alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: 'var(--texte2)' }}>{nbRemplies} lignes remplies · {valides.length} valides ({palOk} pal.) · {nbErr} à corriger</span>
        <div className="row" style={{ alignItems: 'center' }}>
          {msg && <span className={msg.ok ? 'msg' : 'msg err'}>{msg.texte} {msg.voir && <button className="btn" style={{ minHeight: 30, marginLeft: 6 }} onClick={allerConsulter}>Voir les dispos</button>}</span>}
          <button className="btn primaire" style={{ minHeight: 44 }} disabled={!valides.length || envoi} onClick={publier}>{envoi ? 'Publication…' : 'Publier les lignes valides'}</button>
        </div>
      </div>
    </section>
  );
}
