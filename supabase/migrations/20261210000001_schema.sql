-- Réservations des ordres de chargement — Transit Fruits Port-Vendres
-- Schéma principal. Toutes les tables sont fermées à l'accès direct (RLS sans politique) :
-- l'application lit et écrit uniquement côté serveur, avec la clé service_role,
-- après avoir vérifié le profil de l'utilisateur ou le jeton de la mûrisserie.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- paramètres
create table parametres (
  id            smallint primary key default 1 check (id = 1),
  heure_cutoff  time not null default '11:00',
  fuseau        text not null default 'Europe/Paris',
  modifie_le    timestamptz not null default now()
);
insert into parametres (id) values (1);

-- Samedis ouverts et jours fermés (fériés)
create table calendrier_exceptions (
  jour  date primary key,
  type  text not null check (type in ('ouvert', 'ferme'))
);

-- ---------------------------------------------------------------- référentiels
create table navires (
  id          serial primary key,
  nom         text not null unique check (nom ~ 'SEM [0-9]+'),
  statut      text not null default 'actif' check (statut in ('actif', 'cloture')),
  cree_le     timestamptz not null default now(),
  cloture_le  timestamptz
);

create table produits (
  cip           integer primary key,
  libelle       text not null,
  code_article  text unique,
  origine       text
);

create table destinataires (
  id       serial primary key,
  nom      text not null unique,
  slug     text not null unique,
  jeton    text not null unique default encode(gen_random_bytes(18), 'hex'),
  actif    boolean not null default true,
  cree_le  timestamptz not null default now()
);

-- Utilisateurs Transit Fruits (admin ou consultation), reconnus par leur e-mail de connexion
create table utilisateurs (
  id       uuid primary key default gen_random_uuid(),
  email    text not null unique,
  nom      text not null,
  role     text not null check (role in ('admin', 'tf')),
  cree_le  timestamptz not null default now()
);

-- ---------------------------------------------------------------- créneaux
-- Rang d'une demi-journée : (date - 30/12/1899) × 10 + 1 (AM) ou 2 (PM),
-- identique au classeur maître, ce qui garde l'ordre chronologique.
create function rang_de(p_jour date, p_creneau text) returns integer
language sql immutable as $$
  select ((p_jour - date '1899-12-30') * 10 + case when p_creneau = 'PM' then 2 else 1 end)::integer
$$;

-- ---------------------------------------------------------------- dispos
create table dispos (
  id                  bigserial primary key,
  navire_id           integer not null references navires(id) on delete cascade,
  cip                 integer not null references produits(cip),
  jour                date not null,
  creneau             text not null default 'AM' check (creneau in ('AM', 'PM')),
  quantite            integer not null check (quantite > 0),
  rang                integer generated always as (((jour - date '1899-12-30') * 10 + case when creneau = 'PM' then 2 else 1 end)) stored,
  designation_collee  text,
  cree_le             timestamptz not null default now(),
  cree_par            text
);
create index dispos_cle on dispos (navire_id, cip, rang);

-- ---------------------------------------------------------------- ordres de chargement
create table ordres (
  id              bigserial primary key,
  destinataire_id integer not null references destinataires(id),
  reference       text not null check (length(trim(reference)) > 0),
  jour            date not null,
  creneau         text not null check (creneau in ('AM', 'PM')),
  rang            integer generated always as (((jour - date '1899-12-30') * 10 + case when creneau = 'PM' then 2 else 1 end)) stored,
  statut          text not null default 'actif' check (statut in ('actif', 'annule')),
  cree_le         timestamptz not null default now(),
  modifie_le      timestamptz not null default now(),
  annule_le       timestamptz,
  annule_par      text
);
create unique index ordres_reference_active on ordres (destinataire_id, upper(trim(reference))) where statut = 'actif';
create index ordres_rang on ordres (rang) where statut = 'actif';

create table lignes (
  id         bigserial primary key,
  ordre_id   bigint not null references ordres(id) on delete cascade,
  navire_id  integer not null references navires(id) on delete cascade,
  cip        integer not null references produits(cip),
  quantite   integer not null check (quantite > 0)
);
create index lignes_cle on lignes (navire_id, cip);
create index lignes_ordre on lignes (ordre_id);

-- ---------------------------------------------------------------- journal
create table journal (
  id          bigserial primary key,
  horodatage  timestamptz not null default now(),
  acteur      text not null,
  action      text not null,
  details     jsonb
);

-- ---------------------------------------------------------------- sécurité
alter table parametres            enable row level security;
alter table calendrier_exceptions enable row level security;
alter table navires               enable row level security;
alter table produits              enable row level security;
alter table destinataires         enable row level security;
alter table utilisateurs          enable row level security;
alter table dispos                enable row level security;
alter table ordres                enable row level security;
alter table lignes                enable row level security;
alter table journal               enable row level security;
