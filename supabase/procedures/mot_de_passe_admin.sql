-- Procédure de secours : donner un mot de passe PROVISOIRE à un compte ADMIN existant.
-- Sert pour la bascule vers la connexion par mot de passe, et si plus aucun admin ne peut se connecter.
--
-- Où : Supabase > SQL Editor > New query. Ce n'est pas une migration : à exécuter à la main, une fois par compte.
-- 1. Remplacez les deux valeurs entre apostrophes (lignes v_email et v_mdp), puis cliquez sur Run.
-- 2. Connectez-vous sur /login avec ce mot de passe provisoire : l'app vous demande aussitôt d'en choisir un
--    personnel. Le mot de passe provisoire, visible dans l'historique du SQL Editor, cesse alors de fonctionner.
--
-- Ne touche qu'au compte indiqué (mot de passe et drapeau « provisoire ») ; aucune donnée métier.

do $$
declare
  v_email text := 'prenom.nom@transitfruits-log.com';  -- e-mail du compte admin
  v_mdp   text := 'Provisoire-a-remplacer-2026';       -- mot de passe provisoire, 12 caractères minimum
  v_id    uuid;
begin
  if length(v_mdp) < 12 then raise exception 'Mot de passe provisoire trop court (12 caractères minimum).'; end if;
  if not exists (select 1 from public.utilisateurs where lower(email) = lower(v_email) and role = 'admin') then
    raise exception '% n''est pas un admin de l''app (onglet Accès).', v_email;
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(v_mdp, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         banned_until = null,
         updated_at = now()
   where lower(email) = lower(v_email)
  returning id into v_id;
  if v_id is null then
    raise exception 'Aucun compte Supabase Auth pour %. Créez-le dans Authentication > Users > Add user > Create new user (même e-mail, ce mot de passe, « Auto Confirm User » coché), puis relancez cette requête.', v_email;
  end if;

  update public.utilisateurs set doit_changer_mdp = true, actif = true, auth_id = v_id where lower(email) = lower(v_email);
  perform public.journaliser('procédure SQL (Supabase)', 'mot_de_passe_reinitialise', jsonb_build_object('email', lower(v_email)));
  raise notice 'OK : connectez-vous sur /login avec ce mot de passe provisoire, puis choisissez le vôtre.';
end $$;
