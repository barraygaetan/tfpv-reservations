# CLAUDE.md — Réservations des ordres de chargement (TFPV)

App web de Transit Fruits Port-Vendres : TFPV publie les dispos de palettes par navire,
16 mûrisseries réservent leurs camions. **En production** sur https://tfpv-reservations.vercel.app
depuis le 10/12/2026. Le README décrit l'architecture et la mise en ligne : le lire avant tout gros changement.

Langue : tout en français (code métier, commentaires, messages d'interface, commits).

## Règles de travail

- `main` est déployée automatiquement en production par Vercel. Ne jamais pousser directement sur `main` :
  travailler sur une branche et ouvrir une pull request (Vercel crée un aperçu par branche).
- Ne jamais modifier une migration déjà appliquée (`supabase/migrations/2026121000000*`).
  Tout changement de schéma ou de règle = nouvelle migration numérotée à la suite
  (`AAAAMMJJHHMMSS_nom.sql`), à appliquer ensuite sur Supabase.
- Aucun secret dans le dépôt (mots de passe, clés, `DATABASE_URL`, jetons des mûrisseries).
  Les variables sont listées dans `.env.example` et définies dans Vercel.
- Ne pas toucher aux données de production (ordres, dispos, destinataires) sans demande explicite.

## Architecture en bref

- Next.js 15 (App Router) + TypeScript, hébergé sur Vercel (région Paris, `vercel.json`).
- Supabase : Postgres (UE) + e-mails de connexion. Accès base par `pg` côté serveur uniquement (`lib/db.ts`).
- Le navigateur ne parle jamais à la base : tout passe par `app/api/**`, qui vérifie
  le jeton de la mûrisserie (`/r/[jeton]`) ou le profil de l'utilisateur (`lib/auth.ts`).
- Tables fermées à l'API publique Supabase (RLS sans politique, droits retirés à `anon`/`authenticated`). Garder ce principe.

## Règles métier (appliquées en SQL, pas dans le front)

Les règles vivent dans `supabase/migrations/*_regles.sql` : `enregistrer_ordre`, `annuler_ordre`,
`disponible`, `verifier_lignes`, `est_verrouille`, `publier_dispos`, `cloturer_navire`.
Le front peut afficher/prévenir, mais c'est la base qui décide.

- Cut-off : 11 h (heure de Port-Vendres) le dernier jour ouvré avant le jour de chargement
  (lundi → vendredi 11 h). Samedis fermés sauf exception ; jours fériés dans `calendrier_exceptions`.
- Créneaux à la demi-journée (AM/PM), rang = (date − 30/12/1899) × 10 + 1 ou 2 (comme le classeur maître).
- Premier arrivé, premier servi : pas de surbooking ; deux sites ne peuvent pas réserver la même palette
  (verrous dans les fonctions SQL). Une palette « pas encore disponible » au créneau est refusée.
- Une mûrisserie modifie/annule jusqu'au cut-off ; un admin peut annuler tant que le jour n'est pas passé.
- Pas de gestion de stock (c'est l'ERP) : l'app ne gère que dispos publiées et réservations.

## Trois accès

- Gestionnaire mûrisserie : lien personnel `/r/<jeton>`, sans compte.
- Admin : connexion par e-mail sur `/login`, tous les onglets.
- Utilisateur TF : connexion par e-mail, consultation et exports uniquement.

## Commandes

```bash
npm install
npm run dev          # .env.local : DATABASE_URL local, DEV_LOGIN_EMAIL, NEXT_PUBLIC_DEV_LOGIN=1
npm run typecheck
npm run build
psql -v ON_ERROR_STOP=1 -f supabase/tests/regles_test.sql   # règles métier (horloge figée au 10/12/2026)
./supabase/tests/concurrence_test.sh                        # deux sites sur les dernières palettes
```

Avant de proposer une PR : `npm run typecheck` et `npm run build` doivent passer ;
si une règle SQL change, ajouter le contrôle correspondant dans `regles_test.sql` et le lancer.

## Points ouverts connus

- Brancher un SMTP (Brevo envisagé) dans Supabase avant d'ouvrir l'accès à tous les utilisateurs
  (l'envoi intégré est limité et l'antivirus Outlook consomme les liens de connexion).
- Accès admin de dépannage provisoire sur une adresse perso : à retirer à terme.
- Prévoir le passage du dépôt sur un compte GitHub Transit Fruits.
