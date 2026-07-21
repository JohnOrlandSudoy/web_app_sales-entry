-- Seed ONE store + link your manager Auth user
-- Run AFTER schema.sql and AFTER creating the user in Authentication → Users.
--
-- 1) Change the email below to YOUR Auth user email
-- 2) SQL Editor → New query → Run

do $$
declare
  v_email text := 'saleentryproject@gmail.com';  -- ← CHANGE THIS
  v_user_id uuid;
  v_store_id uuid;
begin
  select id into v_user_id
  from auth.users
  where lower(email) = lower(v_email)
  limit 1;

  if v_user_id is null then
    raise exception 'No Auth user for email % — create the user in Authentication → Users first', v_email;
  end if;

  -- Avoid duplicate membership if you re-run
  if exists (select 1 from public.store_members where user_id = v_user_id) then
    raise notice 'User already has a store membership — skipping seed.';
    return;
  end if;

  insert into public.stores (name, store_code, promo_code)
  values ('Sample Store', 'STORE01', 'PROMO01')
  returning id into v_store_id;

  insert into public.store_members (store_id, user_id, role)
  values (v_store_id, v_user_id, 'manager');

  insert into public.store_settings (store_id, system_pin_hash, master_pin_hash)
  values (
    v_store_id,
    extensions.crypt('1234', extensions.gen_salt('bf')),
    extensions.crypt('9999', extensions.gen_salt('bf'))
  );

  insert into public.employees (store_id, promo_code, name, sort_order) values
    (v_store_id, '18897', 'John', 1),
    (v_store_id, '18898', 'Howard Lee', 2);

  raise notice 'OK — store % linked to user %', v_store_id, v_user_id;
end $$;

-- Quick check (should show 1 row):
-- select s.name, u.email
-- from public.store_members m
-- join public.stores s on s.id = m.store_id
-- join auth.users u on u.id = m.user_id;
