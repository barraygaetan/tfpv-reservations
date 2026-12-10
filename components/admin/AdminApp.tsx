'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Ctx, DonneesAdmin } from './types';
import Ordres from './Ordres';
import Coller from './Coller';
import Consulter from './Consulter';
import Murisseries from './Murisseries';
import Kpi from './Kpi';
import Acces from './Acces';
import Navires from './Navires';

type Onglet = 'ordres' | 'coller' | 'consulter' | 'murisseries' | 'kpi' | 'acces' | 'navires';
const ONGLETS_ADMIN: [Onglet, string][] = [['ordres', 'Ordres de chargement'], ['coller', 'Coller les dispos'], ['consulter', 'Consulter les dispos'], ['murisseries', 'Mûrisseries'], ['kpi', 'KPI'], ['acces', 'Accès'], ['navires', 'Navires et paramètres']];
const ONGLETS_TF: [Onglet, string][] = [['ordres', 'Ordres de chargement'], ['consulter', 'Consulter les dispos'], ['kpi', 'KPI']];

export default function AdminApp({ role, nom }: { role: 'admin' | 'tf'; nom: string }) {
  const admin = role === 'admin';
  const [d, setD] = useState<DonneesAdmin | null>(null);
  const [onglet, setOnglet] = useState<Onglet>('ordres');
  const [erreur, setErreur] = useState('');

  const recharger = useCallback(async () => {
    const r = await fetch('/api/admin/data', { cache: 'no-store' });
    if (r.status === 401) { window.location.href = '/login'; return; }
    if (!r.ok) { setErreur('Impossible de charger les données.'); return; }
    setD(await r.json());
  }, []);
  useEffect(() => { recharger(); }, [recharger]);

  const action: Ctx['action'] = useCallback(async (corps) => {
    const r = await fetch('/api/admin/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
    const j = await r.json().catch(() => ({ ok: false, message: 'Erreur réseau : réessayez.' }));
    if (j.ok) await recharger();
    return j;
  }, [recharger]);

  const onglets = admin ? ONGLETS_ADMIN : ONGLETS_TF;
  return (
    <>
      <header className="entete sombre">
        <div className="in">
          <div className="haut">
            <div className="col" style={{ gap: 2 }}>
              <span className="kicker" style={{ color: '#C9D3CD' }}>Transit Fruits Port-Vendres</span>
              <h1>{admin ? 'Administration des réservations' : 'Consultation des réservations'}</h1>
            </div>
            <div className="row" style={{ alignItems: 'center', gap: 10 }}>
              <span className={`pill ${admin ? 'jaune' : 'bleu'}`}>{admin ? 'Admin' : 'Utilisateur TF · lecture seule'}</span>
              <span style={{ fontSize: 13, color: '#C9D3CD' }}>{nom}</span>
              <form action="/logout" method="post"><button className="btn" style={{ minHeight: 32, background: 'transparent', color: '#C9D3CD', borderColor: '#4A5550' }}>Déconnexion</button></form>
            </div>
          </div>
          <div role="tablist" aria-label="Sections" className="onglets">
            {onglets.map(([o, l]) => <button key={o} role="tab" aria-selected={onglet === o} className="onglet" onClick={() => setOnglet(o)}>{l}</button>)}
          </div>
        </div>
      </header>
      <main className="page">
        {erreur && <p className="msg err">{erreur}</p>}
        {!d && !erreur && <p className="muted">Chargement…</p>}
        {d && (() => {
          const ctx: Ctx = { d, admin, recharger, action };
          switch (onglet) {
            case 'ordres': return <Ordres {...ctx} />;
            case 'coller': return admin ? <Coller {...ctx} allerConsulter={() => setOnglet('consulter')} /> : null;
            case 'consulter': return <Consulter {...ctx} />;
            case 'murisseries': return admin ? <Murisseries {...ctx} /> : null;
            case 'kpi': return <Kpi {...ctx} />;
            case 'acces': return admin ? <Acces {...ctx} /> : null;
            case 'navires': return admin ? <Navires {...ctx} /> : null;
          }
        })()}
      </main>
    </>
  );
}
