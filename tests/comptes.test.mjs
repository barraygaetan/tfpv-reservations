// Tests de bout en bout de la connexion par mot de passe des utilisateurs Transit Fruits.
//
// Ils parlent à l'app en marche (BASE_URL) branchée sur une base de TEST et un serveur Supabase Auth de TEST,
// et créent puis suppriment des comptes en @test.local. Ne jamais les lancer contre la production :
// le script refuse une DATABASE_URL hébergée chez Supabase.
//
//   BASE_URL=http://localhost:3001 DATABASE_URL=… SUPABASE_URL=http://localhost:9998 SUPABASE_SERVICE_ROLE_KEY=… \
//     node --test tests/
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const DB = process.env.DATABASE_URL ?? '';
if (!DB || /supabase\.(co|com)/.test(DB)) throw new Error('DATABASE_URL de test requise (jamais la base de production).');
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY de test requises.');

const db = new pg.Pool({ connectionString: DB });
const authAdmin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).auth.admin;

const ADMIN = 'admin@test.local';
const TF = 'tf@test.local';
const PROVISOIRE_ADMIN = 'Provisoire-bascule-2026';
const MDP_ADMIN = 'ma phrase secrète de test 2026';
const MDP_TF_PROVISOIRE = 'Provisoire-TF-xY7!';
const MDP_TF = 'phrase du collègue TF 2026';

/** Navigateur minimal : garde les cookies de session entre les requêtes. */
class Navigateur {
  cookies = new Map();
  async req(chemin, { method = 'GET', corps } = {}) {
    const r = await fetch(BASE + chemin, {
      method, redirect: 'manual',
      headers: { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...(corps ? { 'content-type': 'application/json' } : {}) },
      body: corps ? JSON.stringify(corps) : undefined
    });
    for (const c of r.headers.getSetCookie()) {
      const [kv] = c.split(';');
      const i = kv.indexOf('=');
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (!v || /max-age=0/i.test(c)) this.cookies.delete(k); else this.cookies.set(k, v);
    }
    const texte = await r.text();
    let json = null;
    try { json = JSON.parse(texte); } catch { /* page HTML */ }
    return { status: r.status, location: r.headers.get('location'), json, texte };
  }
  connexion(email, motDePasse) { return this.req('/api/auth/connexion', { method: 'POST', corps: { email, motDePasse } }); }
  action(corps) { return this.req('/api/admin/action', { method: 'POST', corps }); }
  changer(corps) { return this.req('/api/compte/mot-de-passe', { method: 'POST', corps }); }
}

const idDe = async (email) => (await db.query('select id from utilisateurs where email = $1', [email])).rows[0]?.id;
const etat = async (email) => (await db.query('select actif, doit_changer_mdp from utilisateurs where email = $1', [email])).rows[0];

async function nettoyer() {
  await db.query(`delete from utilisateurs where email like '%@test.local'`);
  const { data } = await authAdmin.listUsers({ perPage: 1000 });
  for (const u of data.users.filter((x) => x.email?.endsWith('@test.local'))) await authAdmin.deleteUser(u.id);
}

before(async () => {
  await nettoyer();
  // Situation de départ en production : l'admin existe dans l'app et dans Supabase Auth (connexions passées par lien), sans mot de passe.
  await db.query(`insert into utilisateurs (email, nom, role) values ($1, 'Admin Test', 'admin')`, [ADMIN]);
  const { error } = await authAdmin.createUser({ email: ADMIN, email_confirm: true });
  assert.equal(error, null);
});
after(async () => { await nettoyer(); await db.end(); });

describe('Transition : mot de passe admin par la procédure SQL de secours', () => {
  test('la procédure donne un mot de passe provisoire à un admin existant', async () => {
    const sql = readFileSync(new URL('../supabase/procedures/mot_de_passe_admin.sql', import.meta.url), 'utf8')
      .replace("'prenom.nom@transitfruits-log.com'", `'${ADMIN}'`).replace("'Provisoire-a-remplacer-2026'", `'${PROVISOIRE_ADMIN}'`);
    await db.query(sql);
    assert.deepEqual(await etat(ADMIN), { actif: true, doit_changer_mdp: true });
  });

  test('elle refuse un compte qui n’est pas admin', async () => {
    const sql = readFileSync(new URL('../supabase/procedures/mot_de_passe_admin.sql', import.meta.url), 'utf8')
      .replace("'prenom.nom@transitfruits-log.com'", `'inconnu@test.local'`);
    await assert.rejects(db.query(sql), /n'est pas un admin/);
  });
});

describe('Connexion', () => {
  test('KO : mauvais mot de passe et adresse inconnue donnent le même message générique', async () => {
    const a = await new Navigateur().connexion(ADMIN, 'mauvais mot de passe');
    const b = await new Navigateur().connexion('personne@test.local', 'mauvais mot de passe');
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.json.message, 'E-mail ou mot de passe incorrect.');
    assert.equal(b.json.message, a.json.message);
  });

  test('sans session : pages renvoyées vers /login, API admin en 401', async () => {
    const n = new Navigateur();
    assert.match((await n.req('/admin')).location, /\/login$/);
    assert.match((await n.req('/compte')).location, /\/login$/);
    assert.equal((await n.req('/api/admin/data')).status, 401);
  });

  test('la page /login ne propose plus de lien magique et les anciennes pages de lien n’existent plus', async () => {
    const page = await new Navigateur().req('/login');
    assert.match(page.texte, /Mot de passe/);
    assert.doesNotMatch(page.texte, /Recevoir|invitation|code reçu/i);
    assert.equal((await new Navigateur().req('/auth/confirm')).status, 404);
  });
});

describe('Changement obligatoire du mot de passe provisoire', () => {
  const admin = new Navigateur();

  test('connexion OK avec le provisoire, renvoi vers « Choisir mon mot de passe »', async () => {
    const r = await admin.connexion(ADMIN, PROVISOIRE_ADMIN);
    assert.equal(r.status, 200);
    assert.equal(r.json.redirection, '/compte/choisir');
  });

  test('tant qu’il n’est pas changé : pages et API de l’app refusées côté serveur', async () => {
    assert.match((await admin.req('/admin')).location, /\/compte\/choisir$/);
    assert.match((await admin.req('/compte')).location, /\/compte\/choisir$/);
    assert.equal((await admin.req('/api/admin/data')).status, 403);
    assert.equal((await admin.action({ action: 'ajouter_navire', nom: 'TEST SEM 1' })).status, 403);
    assert.equal((await admin.req('/compte/choisir')).status, 200);
  });

  test('refus : trop court, confirmation différente, provisoire réutilisé', async () => {
    assert.match((await admin.changer({ nouveau: 'court', confirmation: 'court' })).json.message, /12 caractères/);
    assert.match((await admin.changer({ nouveau: MDP_ADMIN, confirmation: MDP_ADMIN + 'x' })).json.message, /pas identiques/);
    assert.match((await admin.changer({ nouveau: PROVISOIRE_ADMIN, confirmation: PROVISOIRE_ADMIN })).json.message, /différent du mot de passe provisoire/);
    assert.equal((await etat(ADMIN)).doit_changer_mdp, true);
  });

  test('après le choix : accès ouvert, le provisoire ne marche plus, le nouveau oui', async () => {
    const r = await admin.changer({ nouveau: MDP_ADMIN, confirmation: MDP_ADMIN });
    assert.equal(r.json.ok, true, r.json.message);
    assert.equal((await admin.req('/api/admin/data')).status, 200);
    assert.match((await admin.req('/compte/choisir')).location, /\/admin$/);
    assert.equal((await new Navigateur().connexion(ADMIN, PROVISOIRE_ADMIN)).status, 401);
    const n = await new Navigateur().connexion(ADMIN, MDP_ADMIN);
    assert.equal(n.json.redirection, '/admin');
  });
});

describe('Gestion des comptes par l’admin', () => {
  const admin = new Navigateur();
  const tf = new Navigateur();

  before(async () => { assert.equal((await admin.connexion(ADMIN, MDP_ADMIN)).status, 200); });

  test('création d’un utilisateur TF avec mot de passe provisoire (trop court refusé)', async () => {
    const court = await admin.action({ action: 'ajouter_utilisateur', nom: 'Collègue TF', email: TF, role: 'tf', motDePasse: 'court' });
    assert.equal(court.json.ok, false);
    const r = await admin.action({ action: 'ajouter_utilisateur', nom: 'Collègue TF', email: TF, role: 'tf', motDePasse: MDP_TF_PROVISOIRE });
    assert.equal(r.json.ok, true, r.json.message);
    assert.deepEqual(await etat(TF), { actif: true, doit_changer_mdp: true });
    const { data } = await authAdmin.listUsers({ perPage: 1000 });
    assert.ok(data.users.find((u) => u.email === TF)?.email_confirmed_at, 'adresse confirmée d’office');
  });

  test('premier accès du TF : changement obligatoire puis accès en lecture', async () => {
    assert.equal((await tf.connexion(TF, MDP_TF_PROVISOIRE)).json.redirection, '/compte/choisir');
    assert.equal((await tf.req('/api/admin/data')).status, 403);
    assert.equal((await tf.changer({ nouveau: MDP_TF, confirmation: MDP_TF })).json.ok, true);
    assert.equal((await tf.req('/api/admin/data')).status, 200);
  });

  test('un utilisateur TF ne peut faire aucune action admin', async () => {
    const tfId = await idDe(TF), adminId = await idDe(ADMIN);
    for (const corps of [
      { action: 'ajouter_utilisateur', nom: 'Intrus', email: 'intrus@test.local', role: 'admin', motDePasse: 'Intrus-motdepasse-1' },
      { action: 'mdp_provisoire', id: adminId, motDePasse: 'Intrus-motdepasse-1' },
      { action: 'activer_utilisateur', id: adminId, actif: false },
      { action: 'role_utilisateur', id: tfId, role: 'admin' },
      { action: 'retirer_utilisateur', id: adminId }
    ]) {
      const r = await tf.action(corps);
      assert.equal(r.status, 403, corps.action);
    }
    assert.equal((await db.query(`select role from utilisateurs where email = $1`, [TF])).rows[0].role, 'tf');
    assert.equal((await etat(ADMIN)).actif, true);
  });

  test('Mon compte : le mot de passe actuel est exigé', async () => {
    assert.equal((await tf.req('/compte')).status, 200);
    const sans = await tf.changer({ nouveau: 'une autre phrase 2026', confirmation: 'une autre phrase 2026' });
    assert.match(sans.json.message, /actuel incorrect/);
    const faux = await tf.changer({ actuel: 'pas le bon du tout', nouveau: 'une autre phrase 2026', confirmation: 'une autre phrase 2026' });
    assert.match(faux.json.message, /actuel incorrect/);
    const ok = await tf.changer({ actuel: MDP_TF, nouveau: 'une autre phrase 2026', confirmation: 'une autre phrase 2026' });
    assert.equal(ok.json.ok, true);
    assert.equal((await tf.changer({ actuel: 'une autre phrase 2026', nouveau: MDP_TF, confirmation: MDP_TF })).json.ok, true);
  });

  test('désactivation : session en cours refusée, connexion refusée ; réactivation : connexion rétablie', async () => {
    const id = await idDe(TF);
    assert.equal((await admin.action({ action: 'activer_utilisateur', id, actif: false })).json.ok, true);
    assert.equal((await tf.req('/api/admin/data')).status, 401);
    assert.match((await tf.req('/admin')).location, /\/login/);
    const r = await new Navigateur().connexion(TF, MDP_TF);
    assert.equal(r.status, 401);
    assert.equal(r.json.message, 'E-mail ou mot de passe incorrect.');
    // Bloqué aussi dans Supabase Auth : une connexion directe à Supabase échoue.
    const direct = await createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
      .auth.signInWithPassword({ email: TF, password: MDP_TF });
    assert.ok(direct.error, 'compte bloqué dans Supabase Auth');

    assert.equal((await admin.action({ action: 'activer_utilisateur', id, actif: true })).json.ok, true);
    const tf2 = new Navigateur();
    assert.equal((await tf2.connexion(TF, MDP_TF)).json.redirection, '/admin');
    assert.equal((await tf2.req('/api/admin/data')).status, 200);
  });

  test('réinitialisation : nouveau provisoire, l’ancien mot de passe ne marche plus, changement forcé', async () => {
    const tf3 = new Navigateur();
    assert.equal((await tf3.connexion(TF, MDP_TF)).status, 200);
    const r = await admin.action({ action: 'mdp_provisoire', id: await idDe(TF), motDePasse: 'Nouveau-provisoire-9' });
    assert.equal(r.json.ok, true, r.json.message);
    // Supabase ferme les sessions du compte au changement de mot de passe : la session en cours ne donne plus accès.
    assert.notEqual((await tf3.req('/api/admin/data')).status, 200, 'session en cours refusée');
    assert.equal((await new Navigateur().connexion(TF, MDP_TF)).status, 401);
    assert.equal((await new Navigateur().connexion(TF, 'Nouveau-provisoire-9')).json.redirection, '/compte/choisir');
  });

  test('un admin ne peut ni se désactiver, ni se rétrograder, ni se retirer, ni se réinitialiser', async () => {
    const moi = await idDe(ADMIN);
    for (const corps of [
      { action: 'activer_utilisateur', id: moi, actif: false },
      { action: 'role_utilisateur', id: moi, role: 'tf' },
      { action: 'retirer_utilisateur', id: moi },
      { action: 'mdp_provisoire', id: moi, motDePasse: 'Provisoire-de-moi-1' }
    ]) assert.equal((await admin.action(corps)).json.ok, false, corps.action);
    const r = (await db.query('select role, actif, doit_changer_mdp from utilisateurs where email = $1', [ADMIN])).rows[0];
    assert.deepEqual(r, { role: 'admin', actif: true, doit_changer_mdp: false });
  });

  test('journal : création, réinitialisation, désactivation, réactivation tracées (qui, quand, pour qui), sans mot de passe', async () => {
    const { rows } = await db.query(`select acteur, action, details, horodatage from journal where details->>'email' = $1 order by id`, [TF]);
    const actions = rows.map((r) => r.action);
    for (const a of ['compte_cree', 'mot_de_passe_reinitialise', 'compte_desactive', 'compte_reactive']) {
      const ligne = rows.find((r) => r.action === a);
      assert.ok(ligne, `${a} absent (${actions})`);
      assert.equal(ligne.acteur, ADMIN);
      assert.ok(ligne.horodatage instanceof Date);
    }
    const tout = (await db.query('select string_agg(details::text, \' \') t from journal')).rows[0].t;
    for (const mdp of [PROVISOIRE_ADMIN, MDP_ADMIN, MDP_TF_PROVISOIRE, MDP_TF, 'Nouveau-provisoire-9', 'une autre phrase 2026'])
      assert.ok(!tout.includes(mdp), 'mot de passe trouvé dans le journal');
  });

  test('retrait : le compte Supabase Auth est supprimé', async () => {
    assert.equal((await admin.action({ action: 'retirer_utilisateur', id: await idDe(TF) })).json.ok, true);
    const { data } = await authAdmin.listUsers({ perPage: 1000 });
    assert.equal(data.users.find((u) => u.email === TF), undefined);
  });
});
