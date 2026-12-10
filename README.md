# Réservations des ordres de chargement — Transit Fruits Port-Vendres

Application web qui remplace le classeur Google Sheets « MAITRE_previsions_enlevement » :

- **TFPV** publie les disponibilités de palettes par navire (copier-coller depuis l'extraction).
- **Chaque mûrisserie** réserve ses camions sur sa page « Réservation NOM », selon un format unique, avant le cut-off.
- Les règles (surbooking, « pas encore disponible », cut-off la veille ouvrée à 11 h, samedis ouverts) sont appliquées par la base de données. Deux sites ne peuvent pas réserver la même palette.

## Trois accès

| Accès | Comment on entre | Ce qu'on peut faire |
|---|---|---|
| Gestionnaire mûrisserie | Lien personnel `/r/<jeton>` transmis par TFPV | Voir les dispos, composer ses camions, modifier ou annuler avant le cut-off |
| Admin | E-mail (lien de connexion) sur `/login` | Tout : dispos, ordres, mûrisseries, KPI, accès, navires et paramètres |
| Utilisateur TF | E-mail sur `/login` | Consulter les ordres, les dispos et les KPI, exporter en .xlsx |

## Architecture

- **Next.js 15** (pages et API), hébergé sur **Vercel**, région Paris (`vercel.json`).
- **Supabase** : base **Postgres** (région UE) et envoi des e-mails de connexion.
- Le navigateur ne parle jamais directement à la base : toutes les lectures et écritures passent par les routes `/api`, qui vérifient le jeton de la mûrisserie ou le profil de l'utilisateur. Les tables sont fermées à l'API publique de Supabase (RLS activée sans politique, droits retirés aux rôles `anon` et `authenticated`).
- Les règles métier sont dans `supabase/migrations/` (fonctions `enregistrer_ordre`, `disponible`, `est_verrouille`, `cloturer_navire`…).

```
app/                 pages (/r/[jeton], /admin, /login) et routes API
components/client/   page de réservation d'une mûrisserie
components/admin/    onglets admin / utilisateur TF
lib/                 accès base, authentification, dates, export Excel
supabase/migrations/ schéma et règles métier (SQL)
supabase/tests/      tests des règles (SQL) et test de concurrence
scripts/             import initial depuis le classeur maître
```

## Mise en ligne (première fois)

### 1. Supabase
1. Créer un compte sur supabase.com au nom de Transit Fruits, puis un projet **dans une région UE** (Paris ou Francfort). Noter le mot de passe de la base.
2. *SQL Editor* : exécuter dans l'ordre les trois fichiers de `supabase/migrations/`.
3. Générer l'import depuis le classeur maître (export .xlsx du Google Sheets) :
   ```bash
   pip install openpyxl
   python3 scripts/import_classeur.py MAITRE_previsions_enlevement.xlsx > supabase/seed.sql
   ```
   puis exécuter `supabase/seed.sql` dans le *SQL Editor*. Le script indique ce qu'il a ignoré (CIP non référencés, réservations sans créneau…).
4. Créer le premier admin :
   ```sql
   insert into utilisateurs (email, nom, role) values ('prenom.nom@transitfruits-log.com', 'Gaëtan', 'admin');
   ```
5. *Authentication > URL Configuration* : *Site URL* = l'adresse Vercel (étape 2), et ajouter `https://<adresse>/auth/callback` aux *Redirect URLs*.
6. *Authentication > Emails > SMTP* : brancher un serveur d'envoi (SMTP de l'entreprise ou service type Brevo/Resend). L'envoi intégré de Supabase est limité à quelques e-mails par heure.
7. *Authentication > Providers > Email* : désactiver « Allow new users to sign up ». Seuls les utilisateurs ajoutés dans l'onglet Accès reçoivent un lien.

### 2. GitHub et Vercel
1. Pousser ce dossier dans un dépôt GitHub **privé**.
2. Sur vercel.com : *Add New > Project*, importer le dépôt (framework détecté : Next.js).
3. Variables d'environnement (voir `.env.example`) :
   - `DATABASE_URL` : Supabase *Connect > Transaction pooler* (port 6543), avec le mot de passe de la base
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` : *Project Settings > API*
   - `NEXT_PUBLIC_SITE_URL` : l'adresse de l'app, par ex. `https://reservations-tfpv.vercel.app`
   - **Ne pas** définir `DEV_LOGIN_EMAIL` ni `NEXT_PUBLIC_DEV_LOGIN` en production.
4. *Deploy*. Puis revenir à l'étape Supabase 5 avec l'adresse définitive.
5. Se connecter sur `/login` avec l'e-mail admin, puis : onglet **Accès** pour les autres utilisateurs, onglet **Mûrisseries** pour copier les liens.

## Bascule des 16 mûrisseries (big bang)

**J-5 à J-2**
- [ ] Import du classeur maître et vérification : onglet *Navires et paramètres* (quantités par navire) et *Ordres de chargement* (réservations reprises) comparés au classeur.
- [ ] Cut-off réglé (11:00), samedis ouverts et jours fériés de la période saisis (25/12, 01/01).
- [ ] Test complet par TFPV sur un destinataire de test : collage des dispos, réservation, refus surbooking, modification, annulation, export.
- [ ] Message aux 16 responsables de site : date de bascule, lien personnel, consigne « ne plus utiliser le classeur ni les mails à partir de J ». Joindre une capture de la page.

**J (idéalement un lundi, avant le cut-off de 11 h)**
- [ ] Dernier import des réservations du classeur (ou saisie par TFPV des ordres en cours), puis classeurs mûrisseries passés en lecture seule.
- [ ] Publication des dispos du jour dans l'app.
- [ ] Envoi des liens.
- [ ] À 11 h : vérifier dans *Ordres de chargement* que chaque site a réservé ; relancer par téléphone ceux qui n'apparaissent pas.

**J+1 à J+10**
- [ ] Suivi quotidien des refus et des questions des sites.
- [ ] Le classeur reste consultable en lecture seule comme filet de sécurité, puis archivé.

En cas de fuite d'un lien : onglet *Mûrisseries* > **Nouveau lien** (l'ancien cesse aussitôt de fonctionner) ou **Désactiver**.

## Développement local

```bash
npm install
cp .env.example .env.local      # DATABASE_URL vers un Postgres local, DEV_LOGIN_EMAIL=<e-mail admin>, NEXT_PUBLIC_DEV_LOGIN=1
npm run dev
```
Avec `DEV_LOGIN_EMAIL`, la page `/login` affiche un bouton de connexion sans e-mail (désactivé en production).

Tests des règles métier sur une base importée :
```bash
psql -f supabase/tests/regles_test.sql          # 31 contrôles : cut-off, samedis, surbooking, modification, clôture…
./supabase/tests/concurrence_test.sh            # deux sites réservent les dernières palettes en même temps
```
