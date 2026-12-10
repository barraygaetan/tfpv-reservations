'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CreneauOuvert, EtatJour, LigneOrdre, LigneSaisie, Verification } from '@/lib/types';
import { creneauCourt, heureLimite, jourCourt, jourLong, creneauLabel, plural } from '@/lib/format';

interface Donnees { navires: { id: number; nom: string }[]; creneaux: CreneauOuvert[]; lignes: LigneOrdre[]; etats: Record<string, EtatJour>; cutoff: string }
interface DispoRow { cip: number; libelle: string; a_quai: number; reserve: number; disponible: number; arrivees: { jour: string; creneau: string; quantite: number }[] }
type Onglet = 'dispos' | 'ordres' | 'recap';
interface Composition { id: number | null; reference: string; rang: string; lignes: LigneSaisie[] }

const ligneVide = (navire: number | ''): LigneSaisie => ({ navire_id: navire, cip: '', quantite: '' });

export default function ClientApp({ jeton, nom }: { jeton: string; nom: string }) {
  const base = `/api/r/${jeton}`;
  const [d, setD] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState('');
  const [onglet, setOnglet] = useState<Onglet>('dispos');

  const charger = useCallback(async () => {
    const r = await fetch(`${base}/data`, { cache: 'no-store' });
    if (!r.ok) { setErreur('Lien invalide ou désactivé.'); return; }
    setD(await r.json());
  }, [base]);
  useEffect(() => { charger(); }, [charger]);

  // ---- Disponibilités
  const [dNav, setDNav] = useState<number | null>(null);
  const [dRang, setDRang] = useState<string>('');
  const [dRecherche, setDRecherche] = useState('');
  const [dRows, setDRows] = useState<DispoRow[] | null>(null);
  useEffect(() => {
    if (!d) return;
    if (dNav === null && d.navires.length) setDNav(d.navires[d.navires.length - 1].id);
    if (!dRang && d.creneaux.length) setDRang(String(d.creneaux[0].rang));
  }, [d, dNav, dRang]);
  useEffect(() => {
    if (dNav === null || !dRang) return;
    setDRows(null);
    fetch(`${base}/dispos?navire=${dNav}&rang=${dRang}`, { cache: 'no-store' }).then((r) => r.json()).then((j) => setDRows(j.rows ?? []));
  }, [base, dNav, dRang, d?.lignes.length]);

  // ---- Composition d'un camion
  const premierNav = d?.navires[d.navires.length - 1]?.id ?? '';
  const [comp, setComp] = useState<Composition>({ id: null, reference: '', rang: '', lignes: [ligneVide('')] });
  const [verifs, setVerifs] = useState<Verification[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    if (d && !comp.rang && d.creneaux.length) setComp((c) => ({ ...c, rang: String(d.creneaux[0].rang), lignes: c.lignes.map((l) => (l.navire_id === '' ? { ...l, navire_id: premierNav } : l)) }));
  }, [d, comp.rang, premierNav]);

  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!comp.rang) return;
    if (minuteur.current) clearTimeout(minuteur.current);
    minuteur.current = setTimeout(async () => {
      const r = await fetch(`${base}/verifier`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rang: Number(comp.rang), lignes: comp.lignes, ordre_id: comp.id }) });
      if (r.ok) setVerifs((await r.json()).lignes ?? []);
    }, 250);
  }, [base, comp]);

  const creneauChoisi = d?.creneaux.find((c) => String(c.rang) === comp.rang);
  const total = comp.lignes.reduce((a, l) => a + (Number.parseInt(l.quantite, 10) || 0), 0);
  const peutEnregistrer = !!comp.reference.trim() && comp.lignes.length > 0 && verifs.length === comp.lignes.length && verifs.every((v) => v.type === 'ok') && !envoi;

  const setLigne = (i: number, p: Partial<LigneSaisie>) => { setMsg(null); setComp((c) => ({ ...c, lignes: c.lignes.map((l, k) => (k === i ? { ...l, ...p } : l)) })); };

  async function enregistrer() {
    if (!creneauChoisi) return;
    if (!comp.reference.trim()) { setMsg({ ok: false, texte: 'Indiquez la référence de chargement.' }); return; }
    setEnvoi(true);
    const r = await fetch(`${base}/ordres`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: comp.id, reference: comp.reference, jour: creneauChoisi.jour, creneau: creneauChoisi.creneau, lignes: comp.lignes })
    });
    const j = await r.json().catch(() => ({ ok: false, message: 'Erreur réseau : réessayez.' }));
    setEnvoi(false);
    if (j.ok) {
      setMsg({ ok: true, texte: `Camion ${comp.reference.trim()} ${comp.id ? 'modifié' : 'enregistré'} (${total} pal.). Retrouvez-le dans le récapitulatif.` });
      setComp({ id: null, reference: '', rang: comp.rang, lignes: [ligneVide(premierNav)] });
      setVerifs([]);
      charger();
    } else {
      setMsg({ ok: false, texte: j.message ?? 'Réservation refusée.' });
    }
  }

  // ---- Récapitulatif
  const ordres = useMemo(() => {
    const m = new Map<number, { id: number; reference: string; jour: string; creneau: string; rang: number; lignes: LigneOrdre[] }>();
    (d?.lignes ?? []).forEach((l) => {
      if (!m.has(l.ordre_id)) m.set(l.ordre_id, { id: l.ordre_id, reference: l.reference, jour: l.jour, creneau: l.creneau, rang: l.rang, lignes: [] });
      m.get(l.ordre_id)!.lignes.push(l);
    });
    return Array.from(m.values());
  }, [d]);
  const groupes = useMemo(() => {
    const g = new Map<number, typeof ordres>();
    ordres.forEach((o) => { if (!g.has(o.rang)) g.set(o.rang, []); g.get(o.rang)!.push(o); });
    return Array.from(g.entries()).sort((a, b) => a[0] - b[0]);
  }, [ordres]);
  const [recapMsg, setRecapMsg] = useState<{ ok: boolean; texte: string } | null>(null);

  function modifier(o: (typeof ordres)[number]) {
    setComp({ id: o.id, reference: o.reference, rang: String(o.rang), lignes: o.lignes.map((l) => ({ navire_id: l.navire_id, cip: String(l.cip), quantite: String(l.quantite) })) });
    setMsg(null); setOnglet('ordres');
  }
  async function annuler(o: (typeof ordres)[number]) {
    if (!window.confirm(`Annuler le camion ${o.reference} ?`)) return;
    const r = await fetch(`${base}/ordres/${o.id}`, { method: 'DELETE' });
    const j = await r.json().catch(() => ({ ok: false }));
    setRecapMsg(j.ok ? { ok: true, texte: `Camion ${o.reference} annulé : ses palettes sont de nouveau disponibles.` } : { ok: false, texte: j.message ?? 'Annulation refusée.' });
    charger();
  }

  if (erreur) return <main className="login"><div className="card"><h1 className="titre">{erreur}</h1></div></main>;
  if (!d) return <main className="login"><p className="muted">Chargement…</p></main>;

  const prochain = d.creneaux[0];
  const recherche = dRecherche.trim().toLowerCase();
  const lignesDispo = (dRows ?? []).filter((r) => (r.disponible > 0 || r.arrivees.length > 0 || recherche) && (!recherche || String(r.cip).startsWith(recherche) || r.libelle.toLowerCase().includes(recherche)));
  const totalDispo = lignesDispo.reduce((a, r) => a + r.disponible, 0);
  const ongletLabel: Record<Onglet, string> = { dispos: 'Disponibilités', ordres: 'Ordres de chargement', recap: `Récapitulatif (${ordres.filter((o) => !d.etats[o.jour]?.passe).length})` };

  return (
    <>
      <header className="entete">
        <div className="in">
          <div className="haut">
            <div className="col" style={{ gap: 2 }}>
              <span className="kicker">Transit Fruits Port-Vendres</span>
              <h1>Réservation {nom.toUpperCase()}</h1>
            </div>
            {prochain && <span className="pill jaune" style={{ fontSize: 13, padding: '7px 12px' }}>Prochaine clôture : {heureLimite(prochain.limite)} pour les créneaux du {jourCourt(prochain.jour)}</span>}
          </div>
          <div role="tablist" aria-label="Sections" className="onglets">
            {(Object.keys(ongletLabel) as Onglet[]).map((o) => (
              <button key={o} role="tab" aria-selected={onglet === o} className="onglet" onClick={() => setOnglet(o)}>{ongletLabel[o]}</button>
            ))}
          </div>
        </div>
      </header>

      <main className="page">
        {onglet === 'dispos' && (
          <section className="card">
            <div className="entre">
              <div className="col" style={{ gap: 4 }}>
                <h2>Disponibilités</h2>
                <p className="muted">Palettes disponibles au créneau choisi : tout ce qui est à quai jusqu'à ce créneau, moins ce qui est déjà réservé par tous les sites.</p>
              </div>
              <div className="row">
                <div className="col">
                  <label htmlFor="d-cren">Créneau</label>
                  <select id="d-cren" className="fld" value={dRang} onChange={(e) => setDRang(e.target.value)}>
                    {d.creneaux.map((c) => <option key={c.rang} value={c.rang}>{creneauCourt(c.jour, c.creneau)}</option>)}
                  </select>
                </div>
                <div className="col">
                  <label htmlFor="d-q">Rechercher</label>
                  <input id="d-q" className="fld" type="search" placeholder="CIP ou désignation" value={dRecherche} onChange={(e) => setDRecherche(e.target.value)} style={{ width: 220 }} />
                </div>
              </div>
            </div>
            <div role="group" aria-label="Navire" className="row">
              {d.navires.map((n) => <button key={n.id} className="choix" aria-pressed={dNav === n.id} onClick={() => setDNav(n.id)}>{n.nom}</button>)}
            </div>
            <span className="muted">{dRows === null ? 'Chargement…' : `${plural(lignesDispo.length, 'référence')} · ${totalDispo} palettes disponibles`}</span>
            <div className="tableau haut">
              <table style={{ minWidth: 860 }}>
                <thead><tr><th>CIP</th><th>Désignation GTIN</th><th className="num">À quai (cumul)</th><th className="num">Réservé</th><th>Disponible</th><th>Arrivées à venir</th></tr></thead>
                <tbody>
                  {lignesDispo.map((r) => (
                    <tr key={r.cip}>
                      <td style={{ fontWeight: 700 }}>{r.cip}</td><td>{r.libelle}</td><td className="num">{r.a_quai}</td><td className="num">{r.reserve || '—'}</td>
                      <td><span className={`pill ${r.disponible > 0 ? 'ok' : 'neutre'}`}>{r.disponible} pal.</span></td>
                      <td style={{ color: 'var(--muted)' }}>{r.arrivees.map((a) => `+${a.quantite} ${jourCourt(a.jour)} ${a.creneau}`).join(', ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {onglet === 'ordres' && (
          <section className="card accent">
            <div className="entre" style={{ alignItems: 'center' }}>
              <h2>{comp.id ? `Modifier le camion ${comp.reference}` : 'Composer un camion'}</h2>
              {comp.id && <button className="btn gris" onClick={() => { setComp({ id: null, reference: '', rang: comp.rang, lignes: [ligneVide(premierNav)] }); setMsg(null); }}>Abandonner la modification</button>}
            </div>
            <div className="row" style={{ gap: 16 }}>
              <div className="col" style={{ flex: '1 1 220px' }}>
                <label htmlFor="o-ref">Référence de chargement</label>
                <input id="o-ref" className="fld" maxLength={60} value={comp.reference} onChange={(e) => { setMsg(null); setComp({ ...comp, reference: e.target.value }); }} />
              </div>
              <div className="col" style={{ flex: '1 1 220px' }}>
                <label htmlFor="o-cren">Créneau de disponibilité</label>
                <select id="o-cren" className="fld" value={comp.rang} onChange={(e) => { setMsg(null); setComp({ ...comp, rang: e.target.value }); }}>
                  {d.creneaux.map((c) => <option key={c.rang} value={c.rang}>{creneauCourt(c.jour, c.creneau)} — clôture {heureLimite(c.limite)}</option>)}
                </select>
              </div>
              <div className="col" style={{ flex: '1 1 160px', alignItems: 'flex-end', gap: 2 }}>
                <span className="muted">Total du camion</span>
                <span className="chiffre" style={{ fontSize: 30 }}>{total} pal.</span>
              </div>
            </div>
            <div className="tableau">
              <table style={{ minWidth: 1000 }}>
                <thead><tr><th>Navire</th><th>Code CIP</th><th>Désignation GTIN</th><th>Quantité (pal.)</th><th>Contrôle</th><th /></tr></thead>
                <tbody>
                  {comp.lignes.map((l, i) => {
                    const v = verifs[i];
                    const bloque = v && ['surbooking', 'pas_encore_disponible', 'quantite'].includes(v.type);
                    const pill = !v || v.type === 'vide' ? { c: 'neutre', t: 'En attente' } : v.type === 'ok' ? { c: 'ok', t: 'OK' } : v.type === 'surbooking' ? { c: 'err', t: 'Surbooking' } : v.type === 'pas_encore_disponible' ? { c: 'err', t: 'Pas encore disponible' } : v.type === 'quantite' ? { c: 'neutre', t: 'Quantité à saisir' } : { c: 'err', t: 'CIP introuvable' };
                    return (
                      <tr key={i}>
                        <td style={{ width: 240 }}>
                          <select className="fld" aria-label="Navire" style={{ width: '100%' }} value={l.navire_id} onChange={(e) => setLigne(i, { navire_id: Number(e.target.value) })}>
                            {d.navires.map((n) => <option key={n.id} value={n.id}>{n.nom}</option>)}
                          </select>
                        </td>
                        <td style={{ width: 110 }}><input className="fld" inputMode="numeric" aria-label="Code CIP" placeholder="CIP" style={{ width: 96 }} value={l.cip} onChange={(e) => setLigne(i, { cip: e.target.value.replace(/\D/g, '') })} /></td>
                        <td>
                          <div className="col" style={{ gap: 2 }}>
                            <span style={{ fontSize: 13, fontWeight: v?.libelle ? 600 : 400, color: v?.libelle ? undefined : 'var(--gris)' }}>{v?.libelle ?? (l.cip ? '—' : 'Saisir un code CIP')}</span>
                            {v && v.restant !== null && <span className="muted" style={{ fontSize: 12 }}>Disponible au créneau : {v.au_creneau} pal.</span>}
                          </div>
                        </td>
                        <td style={{ width: 110 }}><input className={`fld ${bloque && v.type !== 'quantite' ? 'err' : ''}`} inputMode="numeric" aria-label="Quantité en palettes" placeholder="0" style={{ width: 90 }} value={l.quantite} onChange={(e) => setLigne(i, { quantite: e.target.value.replace(/\D/g, '') })} /></td>
                        <td style={{ width: 260 }}>
                          <div className="col" style={{ gap: 3, alignItems: 'flex-start' }}>
                            <span className={`pill ${pill.c}`}>{pill.t}</span>
                            {v?.message && v.type !== 'quantite' && <span style={{ fontSize: 12, color: '#7A2E10' }}>{v.message}</span>}
                          </div>
                        </td>
                        <td style={{ width: 48, textAlign: 'right' }}>
                          <button aria-label="Supprimer la ligne" onClick={() => setComp({ ...comp, lignes: comp.lignes.filter((_, k) => k !== i) })} style={{ width: 40, height: 40, borderRadius: 9, border: '1px solid var(--champ)', background: '#fff', color: 'var(--rouge)', fontSize: 18 }}>×</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="entre" style={{ alignItems: 'center' }}>
              <button className="btn" style={{ borderStyle: 'dashed' }} onClick={() => setComp({ ...comp, lignes: [...comp.lignes, ligneVide(comp.lignes[comp.lignes.length - 1]?.navire_id || premierNav)] })}>+ Ajouter une ligne</button>
              <div className="row" style={{ alignItems: 'center' }}>
                {msg && <span className={msg.ok ? 'msg' : 'msg err'}>{msg.texte}</span>}
                <button className="btn jaune" disabled={!peutEnregistrer} onClick={enregistrer}>{envoi ? 'Enregistrement…' : comp.id ? 'Enregistrer les modifications' : 'Enregistrer le camion'}</button>
              </div>
            </div>
          </section>
        )}

        {onglet === 'recap' && (
          <section className="col" style={{ gap: 16 }}>
            <div className="entre" style={{ alignItems: 'baseline' }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Récapitulatif des ordres de chargement</h2>
              <span className="muted" style={{ fontSize: 14 }}>{plural(ordres.length, 'camion')} · {ordres.reduce((a, o) => a + o.lignes.reduce((b, l) => b + l.quantite, 0), 0)} palettes</span>
            </div>
            {recapMsg && <p className={recapMsg.ok ? 'msg' : 'msg err'}>{recapMsg.texte}</p>}
            {!groupes.length && <p className="muted" style={{ fontSize: 14 }}>Aucun camion réservé pour l'instant.</p>}
            {groupes.map(([rg, os]) => {
              const etat = d.etats[os[0].jour];
              return (
                <div key={rg} className="groupe" style={{ background: '#fff' }}>
                  <div className="tete">
                    <div className="row" style={{ alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 15, fontWeight: 700 }}>{jourLong(os[0].jour)} — {creneauLabel(os[0].creneau)}</span>
                      <span className={`pill ${etat?.passe ? 'neutre' : etat?.verrouille ? 'err' : 'ok'}`}>{etat?.passe ? 'Passé' : etat?.verrouille ? 'Clos' : `Modifiable jusqu'au ${heureLimite(etat?.limite ?? '')}`}</span>
                    </div>
                    <span style={{ fontSize: 13, color: 'var(--texte2)' }}>{plural(os.length, 'camion')} · {os.reduce((a, o) => a + o.lignes.reduce((b, l) => b + l.quantite, 0), 0)} pal.</span>
                  </div>
                  {os.map((o) => {
                    const cips = new Set(o.lignes.map((l) => l.cip)).size, navs = new Set(o.lignes.map((l) => l.navire_id)).size;
                    const libre = etat && !etat.verrouille;
                    return (
                      <div key={o.id} className="camion">
                        <div className="id"><span style={{ fontSize: 15, fontWeight: 700 }}>{o.reference}</span><span className="muted">{cips === 1 && navs === 1 ? 'Complet · 1 GTIN' : cips > 1 ? `Mixte · ${cips} GTIN` : `Mixte · ${navs} navires`}</span></div>
                        <div className="lignes">
                          {o.lignes.map((l) => <div key={l.ligne_id} className="ligne"><span><span style={{ color: 'var(--muted)' }}>{l.navire}</span> · <strong>{l.cip}</strong> · {l.libelle}</span><span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{l.quantite} pal.</span></div>)}
                        </div>
                        <div className="actions">
                          <span className="chiffre" style={{ fontSize: 18, minWidth: 64, textAlign: 'right' }}>{o.lignes.reduce((a, l) => a + l.quantite, 0)} pal.</span>
                          {libre && <><button className="pastille" onClick={() => modifier(o)}>Modifier</button><button className="pastille rouge" onClick={() => annuler(o)}>Annuler</button></>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>
        )}
      </main>
    </>
  );
}
