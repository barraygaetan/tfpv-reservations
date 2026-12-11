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
import Entete, { initiales } from '@/components/Entete';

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
      <Entete
        dessin="bananes"
        surtitre="Transit Fruits · Port-Vendres"
        titre={admin ? 'Administration des réservations' : 'Consultation des réservations'}
        intro={admin ? 'Publiez les disponibilités par navire, suivez les ordres de chargement des mûrisseries et gérez les accès.' : 'Consultez les ordres de chargement, les disponibilités et les KPI, et exportez-les en Excel.'}
        onglets={onglets}
        actif={onglet}
        choisir={setOnglet}
        droite={<>
          <span className={`pill ${admin ? 'marque' : 'bleu'}`}>{admin ? 'Admin' : 'Utilisateur TF · lecture seule'}</span>
          <a className="qui" href="/compte" title="Mon compte : changer mon mot de passe"><span className="avatar" aria-hidden="true">{initiales(nom)}</span>{nom}</a>
          <a className="btn gris" href="/compte" style={{ minHeight: 36 }}>Mon compte</a>
          <form action="/logout" method="post"><button className="btn gris" style={{ minHeight: 36 }}>Déconnexion</button></form>
        </>}
      />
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
