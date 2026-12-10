#!/usr/bin/env bash
# Deux mûrisseries réservent en même temps les 25 dernières palettes de 1484 sur GHANA.
# Une seule doit passer. Utilise la base pointée par les variables PG* (données importées).
set -e
NOW="timestamptz '2026-12-10 06:48 Europe/Paris'"
call() { psql -qtA -c "begin; select enregistrer_ordre((select id from destinataires where nom = '$1'), null, 'CONC-$1', '2026-12-11', 'AM',
  jsonb_build_array(jsonb_build_object('navire_id', (select id from navires where nom like 'GHANA%'), 'cip', 1484, 'quantite', 25)), 'test', $NOW)->>'ok'; select pg_sleep(1.5); commit;"; }
call 'CF Perpignan' > /tmp/conc_a & call 'CF Toulouse' > /tmp/conc_b & wait
A=$(head -1 /tmp/conc_a); B=$(head -1 /tmp/conc_b)
echo "CF Perpignan: $A / CF Toulouse: $B"
psql -qtA -c "delete from ordres where reference like 'CONC-%'" >/dev/null
[ "$A" != "$B" ] && echo "OK : une seule réservation acceptée" || { echo "ÉCHEC : $A / $B"; exit 1; }
