-- Tests des règles métier, sur une base importée depuis le classeur maître.
-- Lancement : psql -v ON_ERROR_STOP=1 -f supabase/tests/regles_test.sql
-- Horloge figée au jeudi 10/12/2026 06:48 (heure de Port-Vendres).
\set ON_ERROR_STOP 1
begin;

create temp table t_now as select timestamptz '2026-12-10 06:48 Europe/Paris' as now;
create function pg_temp.ok(cond boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'ÉCHEC : %', label; end if;
  raise notice 'OK : %', label;
end $$;
create function pg_temp.perp() returns int language sql as $$ select id from destinataires where nom = 'CF Perpignan' $$;
create function pg_temp.nav(p text) returns int language sql as $$ select id from navires where nom like p || '%' $$;

-- Calendrier et cut-off
select pg_temp.ok(dernier_jour_ouvre_avant('2026-12-14') = '2026-12-11', 'le lundi ferme le vendredi');
select pg_temp.ok(not est_verrouille('2026-12-11', (select now from t_now)), 'vendredi 11 ouvert avant 11 h jeudi');
select pg_temp.ok(est_verrouille('2026-12-11', timestamptz '2026-12-10 11:00 Europe/Paris'), 'vendredi 11 clos jeudi à 11 h');
select pg_temp.ok(est_verrouille('2026-12-10', (select now from t_now)), 'aujourd''hui est clos');
select pg_temp.ok(est_verrouille('2026-12-12', (select now from t_now)), 'samedi fermé par défaut');
insert into calendrier_exceptions values ('2026-12-19', 'ouvert');
select pg_temp.ok(not est_verrouille('2026-12-19', (select now from t_now)), 'samedi ouvert réservable');
select pg_temp.ok(dernier_jour_ouvre_avant('2026-12-21') = '2026-12-19', 'avec samedi ouvert, le lundi ferme le samedi');
insert into calendrier_exceptions values ('2026-12-25', 'ferme');
select pg_temp.ok(est_verrouille('2026-12-25', (select now from t_now)), 'jour férié fermé');
select pg_temp.ok(dernier_jour_ouvre_avant('2026-12-28') = '2026-12-24', 'le lundi 28 ferme le jeudi 24 (vendredi 25 férié)');
select pg_temp.ok((select min(jour) from creneaux_ouverts((select now from t_now))) = '2026-12-11', 'premier créneau ouvert : vendredi 11');

-- Réservations valides (les 5 camions d'exemple)
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'PERPV 50 01', '2026-12-11', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1434, 'quantite', 22)), 'test', (select now from t_now)))->>'ok' = 'true', 'camion complet 1 GTIN');
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'PERPV 50 04', '2026-12-14', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 2199, 'quantite', 8),
                    jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1227, 'quantite', 8),
                    jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1212, 'quantite', 6)), 'test', (select now from t_now)))->>'ok' = 'true', 'camion mixte 3 GTIN');
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'PERPV 50 05', '2026-12-15', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('GHANA'), 'cip', 1417, 'quantite', 12),
                    jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1417, 'quantite', 10)), 'test', (select now from t_now)))->>'ok' = 'true', 'camion 1 GTIN sur 2 navires');

-- Refus
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'X1', '2026-12-11', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('GHANA'), 'cip', 1484, 'quantite', 30)), 'test', (select now from t_now)))->'erreurs'->0->>'type' = 'surbooking', 'surbooking refusé');
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'X2', '2026-12-11', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 3463, 'quantite', 400)), 'test', (select now from t_now)))->'erreurs'->0->>'type' = 'pas_encore_disponible', 'pas encore disponible refusé');
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'X3', '2026-12-11', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('GHANA'), 'cip', 1484, 'quantite', 15),
                    jsonb_build_object('navire_id', pg_temp.nav('GHANA'), 'cip', 1484, 'quantite', 15)), 'test', (select now from t_now)))->'erreurs'->1->>'type' = 'surbooking', 'deux lignes du même GTIN cumulées');
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'PERPV 50 01', '2026-12-11', 'PM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1434, 'quantite', 1)), 'test', (select now from t_now)))->>'ok' = 'false', 'référence en double refusée');
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'X4', '2026-12-10', 'PM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1434, 'quantite', 1)), 'test', (select now from t_now)))->>'message' like 'Ce créneau est clos%', 'créneau clos refusé');
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), null, 'X5', '2026-12-11', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('GHANA'), 'cip', 99999, 'quantite', 1)), 'test', (select now from t_now)))->'erreurs'->0->>'type' = 'cip', 'CIP inconnu refusé');
select pg_temp.ok((select count(*) from ordres where reference like 'X%') = 0, 'aucun ordre refusé n''a été écrit');

-- Disponibilités
select pg_temp.ok((select restant from disponible(pg_temp.nav('GHANA'), 1484, rang_de('2026-12-11', 'AM'))) = 25, 'reste 25 pal. de 1484 sur GHANA');
select pg_temp.ok((select disponible from disponibilites(pg_temp.nav('CÔTE'), rang_de('2026-12-11', 'AM')) where cip = 3463) = 362, '362 pal. de 3463 au ven. 11 AM');

-- Modification et annulation
select pg_temp.ok((enregistrer_ordre(pg_temp.perp(), (select id from ordres where reference = 'PERPV 50 01'), 'PERPV 50 01', '2026-12-11', 'PM',
  jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1434, 'quantite', 20)), 'test', (select now from t_now)))->>'ok' = 'true', 'modification avant cut-off');
select pg_temp.ok((select sum(quantite) from lignes l join ordres o on o.id = l.ordre_id where o.reference = 'PERPV 50 01') = 20, 'lignes remplacées');
select pg_temp.ok((annuler_ordre((select id from ordres where reference = 'PERPV 50 01'), pg_temp.perp(), 'test', timestamptz '2026-12-10 12:00 Europe/Paris'))->>'ok' = 'false', 'annulation mûrisserie refusée après cut-off');
select pg_temp.ok((annuler_ordre((select id from ordres where reference = 'PERPV 50 01'), null, 'admin', timestamptz '2026-12-10 12:00 Europe/Paris'))->>'ok' = 'true', 'annulation admin acceptée');

-- Dispos et clôture
select pg_temp.ok((publier_dispos(jsonb_build_array(jsonb_build_object('navire_id', pg_temp.nav('CÔTE'), 'cip', 1449, 'jour', '2026-12-16', 'creneau', 'AM', 'quantite', 10)), 'test'))->>'lignes' = '1', 'publication de dispos');
select pg_temp.ok((cloturer_navire(pg_temp.nav('GHANA'), 'GHANA EXPRESS', 'test'))->>'ok' = 'false', 'clôture refusée si le nom ne correspond pas');
select pg_temp.ok((cloturer_navire(pg_temp.nav('GHANA'), 'GHANA EXPRESS SEM 49', 'test'))->>'ok' = 'true', 'clôture du navire');
select pg_temp.ok((select count(*) from dispos d join navires n on n.id = d.navire_id where n.nom like 'GHANA%') = 0, 'dispos du navire supprimées');
select pg_temp.ok((select count(*) from lignes l join ordres o on o.id = l.ordre_id where o.reference = 'PERPV 50 05') = 1, 'l''autre navire du camion mixte est conservé');

rollback;
