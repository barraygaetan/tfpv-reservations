-- Règles métier : calendrier et cut-off, disponibilités, réservations, dispos, clôture.
-- Toutes les écritures passent par ces fonctions, qui verrouillent les références
-- concernées : deux mûrisseries qui réservent la même palette à la même seconde
-- ne peuvent pas la prendre toutes les deux.

-- ---------------------------------------------------------------- calendrier
create function jour_ouvre(p_jour date) returns boolean
language sql stable as $$
  select coalesce(
    (select type = 'ouvert' from calendrier_exceptions where jour = p_jour),
    extract(isodow from p_jour) between 1 and 5
  )
$$;

-- Dernier jour ouvré strictement avant p_jour (lundi -> vendredi, sauf samedi ouvert)
create function dernier_jour_ouvre_avant(p_jour date) returns date
language plpgsql stable as $$
declare d date := p_jour - 1; n int := 0;
begin
  while not jour_ouvre(d) and n < 31 loop d := d - 1; n := n + 1; end loop;
  return d;
end $$;

-- Heure limite de réservation pour un jour de chargement (heure locale Port-Vendres)
create function heure_limite(p_jour date) returns timestamp
language sql stable as $$
  select dernier_jour_ouvre_avant(p_jour) + (select heure_cutoff from parametres where id = 1)
$$;

create function maintenant_local(p_now timestamptz default now()) returns timestamp
language sql stable as $$
  select p_now at time zone (select fuseau from parametres where id = 1)
$$;

create function est_verrouille(p_jour date, p_now timestamptz default now()) returns boolean
language sql stable as $$
  select not jour_ouvre(p_jour) or maintenant_local(p_now) >= heure_limite(p_jour)
$$;

-- Créneaux encore ouverts aux réservations sur les p_jours prochains jours
create function creneaux_ouverts(p_now timestamptz default now(), p_jours int default 21)
returns table (jour date, creneau text, rang integer, limite timestamp)
language sql stable as $$
  select g.d::date, c.cr, rang_de(g.d::date, c.cr), heure_limite(g.d::date)
  from generate_series(maintenant_local(p_now)::date, maintenant_local(p_now)::date + p_jours, interval '1 day') g(d)
  cross join (values ('AM'), ('PM')) c(cr)
  where not est_verrouille(g.d::date, p_now)
  order by 3
$$;

-- ---------------------------------------------------------------- disponibilités
-- restant    : tout ce qui a été mis à dispo sur le navire, moins toutes les réservations
-- au_creneau : ce qui est à quai jusqu'au créneau inclus, moins ce qui est réservé jusqu'à ce créneau
create function disponible(p_navire integer, p_cip integer, p_rang integer, p_exclure_ordre bigint default null)
returns table (restant integer, au_creneau integer)
language sql stable as $$
  with d as (
    select coalesce(sum(quantite), 0) as tot,
           coalesce(sum(quantite) filter (where rang <= p_rang), 0) as jusqua
    from dispos where navire_id = p_navire and cip = p_cip
  ), r as (
    select coalesce(sum(l.quantite), 0) as tot,
           coalesce(sum(l.quantite) filter (where o.rang <= p_rang), 0) as jusqua
    from lignes l join ordres o on o.id = l.ordre_id
    where o.statut = 'actif' and l.navire_id = p_navire and l.cip = p_cip
      and (p_exclure_ordre is null or o.id <> p_exclure_ordre)
  )
  select (d.tot - r.tot)::integer, least(d.jusqua - r.jusqua, d.tot - r.tot)::integer from d, r
$$;

-- Disponibilités de tout un navire à un créneau (onglet « Disponibilités » des mûrisseries)
create function disponibilites(p_navire integer, p_rang integer)
returns table (cip integer, libelle text, a_quai integer, reserve integer, disponible integer, arrivees jsonb)
language sql stable as $$
  with refs as (select distinct cip from dispos where navire_id = p_navire),
  d as (
    select r.cip,
      (select coalesce(sum(quantite), 0) from dispos x where x.navire_id = p_navire and x.cip = r.cip and x.rang <= p_rang) as a_quai,
      (select coalesce(sum(quantite), 0) from dispos x where x.navire_id = p_navire and x.cip = r.cip) as tot_mad,
      (select coalesce(sum(l.quantite), 0) from lignes l join ordres o on o.id = l.ordre_id
         where o.statut = 'actif' and l.navire_id = p_navire and l.cip = r.cip and o.rang <= p_rang) as resa_r,
      (select coalesce(sum(l.quantite), 0) from lignes l join ordres o on o.id = l.ordre_id
         where o.statut = 'actif' and l.navire_id = p_navire and l.cip = r.cip) as resa_tot,
      (select coalesce(jsonb_agg(jsonb_build_object('jour', a.jour, 'creneau', a.creneau, 'quantite', a.q) order by a.rang), '[]'::jsonb)
         from (select jour, creneau, rang, sum(quantite) q from dispos x where x.navire_id = p_navire and x.cip = r.cip and x.rang > p_rang group by 1, 2, 3) a) as arrivees
    from refs r
  )
  select d.cip, p.libelle, d.a_quai::int, d.resa_r::int,
         greatest(0, least(d.a_quai - d.resa_r, d.tot_mad - d.resa_tot))::int, d.arrivees
  from d join produits p on p.cip = d.cip
  order by d.cip
$$;

-- ---------------------------------------------------------------- journal
create function journaliser(p_acteur text, p_action text, p_details jsonb) returns void
language sql as $$ insert into journal (acteur, action, details) values (p_acteur, p_action, p_details) $$;

-- ---------------------------------------------------------------- réservation
-- p_lignes : [{"navire_id": 1, "cip": 1434, "quantite": 22}, ...]
-- Renvoie {"ok": true, "ordre_id": 12} ou {"ok": false, "message": "...", "erreurs": [{"index": 0, "type": "surbooking", ...}]}
create function enregistrer_ordre(
  p_destinataire_id integer,
  p_ordre_id bigint,
  p_reference text,
  p_jour date,
  p_creneau text,
  p_lignes jsonb,
  p_acteur text,
  p_now timestamptz default now()
) returns jsonb
language plpgsql as $$
declare
  v_rang integer := rang_de(p_jour, p_creneau);
  v_ordre ordres%rowtype;
  v_erreurs jsonb := '[]'::jsonb;
  v_ligne jsonb;
  v_i integer := 0;
  k record;
  dsp record;
  v_id bigint;
begin
  if not exists (select 1 from destinataires where id = p_destinataire_id and actif) then
    return jsonb_build_object('ok', false, 'message', 'Accès désactivé pour ce destinataire.');
  end if;
  if p_creneau not in ('AM', 'PM') then
    return jsonb_build_object('ok', false, 'message', 'Créneau invalide.');
  end if;
  if coalesce(trim(p_reference), '') = '' then
    return jsonb_build_object('ok', false, 'message', 'Indiquez la référence de chargement.');
  end if;
  if est_verrouille(p_jour, p_now) then
    return jsonb_build_object('ok', false, 'message', 'Ce créneau est clos : les réservations ferment à ' ||
      to_char(heure_limite(p_jour), 'HH24"h"MI') || ' le ' || to_char(dernier_jour_ouvre_avant(p_jour), 'DD/MM') || '.');
  end if;
  if p_ordre_id is not null then
    select * into v_ordre from ordres where id = p_ordre_id for update;
    if not found or v_ordre.destinataire_id <> p_destinataire_id or v_ordre.statut <> 'actif' then
      return jsonb_build_object('ok', false, 'message', 'Ordre de chargement introuvable.');
    end if;
    if est_verrouille(v_ordre.jour, p_now) then
      return jsonb_build_object('ok', false, 'message', 'Cet ordre est sur un créneau clos : il ne peut plus être modifié.');
    end if;
  end if;
  if exists (select 1 from ordres where destinataire_id = p_destinataire_id and statut = 'actif'
             and upper(trim(reference)) = upper(trim(p_reference)) and id is distinct from p_ordre_id) then
    return jsonb_build_object('ok', false, 'message', 'La référence ' || trim(p_reference) || ' existe déjà.');
  end if;
  if jsonb_typeof(p_lignes) <> 'array' or jsonb_array_length(p_lignes) = 0 then
    return jsonb_build_object('ok', false, 'message', 'Ajoutez au moins une ligne.');
  end if;

  -- Contrôles ligne par ligne
  for v_ligne in select * from jsonb_array_elements(p_lignes) loop
    if coalesce((v_ligne->>'quantite')::int, 0) <= 0 then
      v_erreurs := v_erreurs || jsonb_build_object('index', v_i, 'type', 'quantite', 'message', 'Quantité à saisir.');
    elsif not exists (select 1 from navires where id = (v_ligne->>'navire_id')::int and statut = 'actif') then
      v_erreurs := v_erreurs || jsonb_build_object('index', v_i, 'type', 'navire', 'message', 'Navire inconnu ou clôturé.');
    elsif not exists (select 1 from dispos where navire_id = (v_ligne->>'navire_id')::int and cip = (v_ligne->>'cip')::int) then
      v_erreurs := v_erreurs || jsonb_build_object('index', v_i, 'type', 'cip', 'message',
        case when exists (select 1 from produits where cip = (v_ligne->>'cip')::int) then 'Ce CIP n''est pas sur ce navire.' else 'CIP inconnu.' end);
    end if;
    v_i := v_i + 1;
  end loop;
  if jsonb_array_length(v_erreurs) > 0 then
    return jsonb_build_object('ok', false, 'message', 'Réservation bloquée : corrigez les lignes signalées.', 'erreurs', v_erreurs);
  end if;

  -- Verrouillage des références dans un ordre fixe, puis contrôle des quantités cumulées
  for k in
    select (e->>'navire_id')::int as navire_id, (e->>'cip')::int as cip, sum((e->>'quantite')::int) as q,
           array_agg(o - 1) as idx
    from jsonb_array_elements(p_lignes) with ordinality t(e, o)
    group by 1, 2 order by 1, 2
  loop
    perform pg_advisory_xact_lock(k.navire_id, k.cip);
    select * into dsp from disponible(k.navire_id, k.cip, v_rang, p_ordre_id);
    if k.q > dsp.restant then
      select v_erreurs || coalesce(jsonb_agg(jsonb_build_object('index', i, 'type', 'surbooking',
        'message', 'Surbooking : quantité déjà attribuée à un autre site, il reste ' || greatest(dsp.restant, 0) || ' pal. sur ce navire.',
        'restant', greatest(dsp.restant, 0))), '[]') into v_erreurs from unnest(k.idx) i;
    elsif k.q > dsp.au_creneau then
      select v_erreurs || coalesce(jsonb_agg(jsonb_build_object('index', i, 'type', 'pas_encore_disponible',
        'message', 'Pas encore disponible : ' || greatest(dsp.au_creneau, 0) || ' pal. sur ce créneau.',
        'au_creneau', greatest(dsp.au_creneau, 0))), '[]') into v_erreurs from unnest(k.idx) i;
    end if;
  end loop;
  if jsonb_array_length(v_erreurs) > 0 then
    return jsonb_build_object('ok', false, 'message', 'Réservation bloquée : corrigez les lignes signalées.', 'erreurs', v_erreurs);
  end if;

  if p_ordre_id is null then
    insert into ordres (destinataire_id, reference, jour, creneau)
    values (p_destinataire_id, trim(p_reference), p_jour, p_creneau) returning id into v_id;
  else
    update ordres set reference = trim(p_reference), jour = p_jour, creneau = p_creneau, modifie_le = now()
    where id = p_ordre_id;
    delete from lignes where ordre_id = p_ordre_id;
    v_id := p_ordre_id;
  end if;
  insert into lignes (ordre_id, navire_id, cip, quantite)
  select v_id, (e->>'navire_id')::int, (e->>'cip')::int, (e->>'quantite')::int from jsonb_array_elements(p_lignes) e;

  perform journaliser(p_acteur, case when p_ordre_id is null then 'ordre_cree' else 'ordre_modifie' end,
    jsonb_build_object('ordre_id', v_id, 'reference', trim(p_reference), 'jour', p_jour, 'creneau', p_creneau, 'lignes', p_lignes));
  return jsonb_build_object('ok', true, 'ordre_id', v_id);
end $$;

-- p_destinataire_id renseigné : annulation par la mûrisserie (soumise au cut-off)
-- p_destinataire_id null      : annulation par un admin (tant que le jour n'est pas passé)
create function annuler_ordre(p_ordre_id bigint, p_destinataire_id integer, p_acteur text, p_now timestamptz default now())
returns jsonb
language plpgsql as $$
declare v ordres%rowtype;
begin
  select * into v from ordres where id = p_ordre_id for update;
  if not found or v.statut <> 'actif' or (p_destinataire_id is not null and v.destinataire_id <> p_destinataire_id) then
    return jsonb_build_object('ok', false, 'message', 'Ordre de chargement introuvable.');
  end if;
  if p_destinataire_id is not null and est_verrouille(v.jour, p_now) then
    return jsonb_build_object('ok', false, 'message', 'Créneau clos : contactez Transit Fruits pour annuler.');
  end if;
  if p_destinataire_id is null and v.jour < maintenant_local(p_now)::date then
    return jsonb_build_object('ok', false, 'message', 'Ordre passé : il ne peut plus être annulé.');
  end if;
  update ordres set statut = 'annule', annule_le = now(), annule_par = p_acteur where id = p_ordre_id;
  perform journaliser(p_acteur, 'ordre_annule', jsonb_build_object('ordre_id', p_ordre_id, 'reference', v.reference));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- dispos
-- p_lignes : [{"navire_id":2,"cip":1449,"jour":"2026-12-15","creneau":"AM","quantite":10,"designation":"..."}]
create function publier_dispos(p_lignes jsonb, p_acteur text) returns jsonb
language plpgsql as $$
declare n integer; pal integer;
begin
  insert into dispos (navire_id, cip, jour, creneau, quantite, designation_collee, cree_par)
  select (e->>'navire_id')::int, (e->>'cip')::int, (e->>'jour')::date, coalesce(nullif(e->>'creneau', ''), 'AM'),
         (e->>'quantite')::int, e->>'designation', p_acteur
  from jsonb_array_elements(p_lignes) e;
  get diagnostics n = row_count;
  select coalesce(sum((e->>'quantite')::int), 0) into pal from jsonb_array_elements(p_lignes) e;
  perform journaliser(p_acteur, 'dispos_publiees', jsonb_build_object('lignes', n, 'palettes', pal));
  return jsonb_build_object('ok', true, 'lignes', n, 'palettes', pal);
end $$;

create function cloturer_navire(p_navire_id integer, p_nom_confirme text, p_acteur text) returns jsonb
language plpgsql as $$
declare v navires%rowtype; n_lignes integer; n_ordres integer;
begin
  select * into v from navires where id = p_navire_id for update;
  if not found or v.statut <> 'actif' then
    return jsonb_build_object('ok', false, 'message', 'Navire introuvable ou déjà clôturé.');
  end if;
  if trim(p_nom_confirme) <> v.nom then
    return jsonb_build_object('ok', false, 'message', 'Le nom retapé ne correspond pas exactement.');
  end if;
  delete from lignes where navire_id = p_navire_id;
  get diagnostics n_lignes = row_count;
  delete from ordres o where o.statut = 'actif' and not exists (select 1 from lignes l where l.ordre_id = o.id);
  get diagnostics n_ordres = row_count;
  delete from dispos where navire_id = p_navire_id;
  update navires set statut = 'cloture', cloture_le = now() where id = p_navire_id;
  perform journaliser(p_acteur, 'navire_cloture', jsonb_build_object('navire', v.nom, 'lignes_supprimees', n_lignes, 'ordres_vides_supprimes', n_ordres));
  return jsonb_build_object('ok', true, 'lignes', n_lignes, 'ordres', n_ordres);
end $$;

-- ---------------------------------------------------------------- vues
-- Une ligne par GTIN réservé : base des ordres de chargement, des exports et des KPI
create view v_lignes_ordres with (security_invoker = true) as
select o.id as ordre_id, o.reference, o.jour, o.creneau, o.rang, o.cree_le, o.modifie_le,
       d.id as destinataire_id, d.nom as destinataire,
       n.id as navire_id, n.nom as navire,
       l.id as ligne_id, l.cip, p.libelle, l.quantite
from ordres o
join destinataires d on d.id = o.destinataire_id
join lignes l on l.ordre_id = o.id
join navires n on n.id = l.navire_id
join produits p on p.cip = l.cip
where o.statut = 'actif';

-- Bilan par navire : quantités disponibles, réservées, solde, % réservé
create view v_bilan_navires with (security_invoker = true) as
select n.id, n.nom, n.statut,
       (select count(distinct cip) from dispos x where x.navire_id = n.id)::int as nb_references,
       (select coalesce(sum(quantite), 0) from dispos x where x.navire_id = n.id)::int as disponible,
       (select coalesce(sum(l.quantite), 0) from lignes l join ordres o on o.id = l.ordre_id
          where o.statut = 'actif' and l.navire_id = n.id)::int as reserve
from navires n;

-- Fonctions et vues réservées au serveur (clé service_role) : rien n'est ouvert
-- aux rôles anon et authenticated de l'API Supabase.
revoke all on all functions in schema public from public;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('revoke all on all functions in schema public from %I', r);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on all tables in schema public to service_role;
    grant all on all sequences in schema public to service_role;
    grant execute on all functions in schema public to service_role;
  end if;
end $$;
