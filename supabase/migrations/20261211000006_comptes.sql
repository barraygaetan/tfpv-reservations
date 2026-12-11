-- Connexion par e-mail et mot de passe des utilisateurs Transit Fruits (admin et utilisateur TF).
-- Les mots de passe sont gérés par Supabase Auth (schéma auth) : aucun mot de passe n'est stocké ici.
-- Migration additive : la version précédente de l'app ignore ces colonnes.

alter table utilisateurs
  add column actif            boolean     not null default true,   -- false : connexion refusée, sessions en cours rejetées
  add column doit_changer_mdp boolean     not null default false,  -- true : mot de passe provisoire, à remplacer avant tout accès
  add column auth_id          uuid        unique,                  -- identifiant du compte Supabase Auth
  add column mdp_modifie_le   timestamptz;                         -- dernier mot de passe choisi par l'utilisateur
