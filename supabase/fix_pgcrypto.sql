-- Fix: crypt() not found inside verify_store_pin / set_store_pins
-- On Supabase, pgcrypto lives in schema "extensions".
-- Run this once in SQL Editor, then try PIN 1234 again.

create extension if not exists pgcrypto with schema extensions;

create or replace function public.verify_store_pin(
  p_store_id uuid,
  p_kind text,
  p_pin text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  h text;
begin
  if auth.uid() is null then
    return false;
  end if;
  if not public.is_store_member(p_store_id) then
    return false;
  end if;
  if p_kind = 'system' then
    select system_pin_hash into h from public.store_settings where store_id = p_store_id;
  elsif p_kind = 'master' then
    select master_pin_hash into h from public.store_settings where store_id = p_store_id;
  else
    return false;
  end if;
  if h is null then
    return false;
  end if;
  return (h = extensions.crypt(p_pin, h));
end;
$$;

create or replace function public.set_store_pins(
  p_store_id uuid,
  p_system_pin text,
  p_master_pin text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_store_member(p_store_id) then
    raise exception 'not a store member';
  end if;
  if p_system_pin is null or length(p_system_pin) <> 4 or p_system_pin !~ '^\d{4}$' then
    raise exception 'system pin must be 4 digits';
  end if;
  if p_master_pin is null or length(p_master_pin) <> 4 or p_master_pin !~ '^\d{4}$' then
    raise exception 'master pin must be 4 digits';
  end if;
  update public.store_settings
  set
    system_pin_hash = extensions.crypt(p_system_pin, extensions.gen_salt('bf')),
    master_pin_hash = extensions.crypt(p_master_pin, extensions.gen_salt('bf')),
    updated_at = now()
  where store_id = p_store_id;
end;
$$;

grant execute on function public.verify_store_pin(uuid, text, text) to authenticated;
grant execute on function public.set_store_pins(uuid, text, text) to authenticated;
