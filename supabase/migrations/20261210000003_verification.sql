-- Contrôle des lignes d'un camion sans rien écrire : sert à l'affichage en direct
-- (descriptif du GTIN, disponible au créneau, alertes) pendant la saisie.
-- Mêmes règles que enregistrer_ordre, qui reste seule juge au moment d'enregistrer.
create function verifier_lignes(p_rang integer, p_lignes jsonb, p_exclure_ordre bigint default null)
returns jsonb
language plpgsql stable as $$
declare
  v_out jsonb := '[]'::jsonb;
  e jsonb; i integer := 0;
  v_nav integer; v_cip integer; v_q integer; v_cumul integer;
  v_lib text; v_restant integer; v_au integer; v_type text; v_msg text;
begin
  for e in select * from jsonb_array_elements(p_lignes) loop
    v_nav := nullif(e->>'navire_id', '')::int;
    v_cip := case when (e->>'cip') ~ '^\s*[0-9]+\s*$' then trim(e->>'cip')::int end;
    v_q := case when (e->>'quantite') ~ '^\s*[0-9]+\s*$' then trim(e->>'quantite')::int else 0 end;
    v_lib := (select libelle from produits where cip = v_cip);
    v_type := null; v_msg := null; v_restant := null; v_au := null;
    if v_cip is null then
      v_type := 'vide';
    elsif not exists (select 1 from dispos where navire_id = v_nav and cip = v_cip) then
      v_type := 'cip';
      v_msg := case when v_lib is null then 'CIP inconnu.' else 'Ce CIP n''est pas sur ce navire.' end;
    else
      select restant, au_creneau into v_restant, v_au from disponible(v_nav, v_cip, p_rang, p_exclure_ordre);
      -- quantité cumulée des lignes précédentes du même camion sur la même référence
      select coalesce(sum(case when (x->>'quantite') ~ '^\s*[0-9]+\s*$' then trim(x->>'quantite')::int else 0 end), 0) into v_cumul
      from jsonb_array_elements(p_lignes) with ordinality t(x, o)
      where o - 1 <> i and nullif(x->>'navire_id', '')::int = v_nav and trim(x->>'cip') = v_cip::text;
      if v_q <= 0 then
        v_type := 'quantite'; v_msg := 'Quantité à saisir.';
      elsif v_q + v_cumul > v_restant then
        v_type := 'surbooking'; v_msg := 'Surbooking : quantité déjà attribuée à un autre site, il reste ' || greatest(v_restant - v_cumul, 0) || ' pal. sur ce navire.';
      elsif v_q + v_cumul > v_au then
        v_type := 'pas_encore_disponible'; v_msg := 'Pas encore disponible : ' || greatest(v_au - v_cumul, 0) || ' pal. sur ce créneau.';
      else
        v_type := 'ok';
      end if;
    end if;
    v_out := v_out || jsonb_build_object('index', i, 'libelle', v_lib, 'type', v_type, 'message', v_msg,
      'restant', v_restant, 'au_creneau', greatest(coalesce(v_au, 0), 0));
    i := i + 1;
  end loop;
  return v_out;
end $$;

revoke all on function verifier_lignes(integer, jsonb, bigint) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on function verifier_lignes(integer, jsonb, bigint) from anon, authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function verifier_lignes(integer, jsonb, bigint) to service_role;
  end if;
end $$;
