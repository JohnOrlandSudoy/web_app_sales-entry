-- Sales Entry Web — multi-store schema + RLS
-- Run in Supabase SQL Editor (brand-new project).
-- Then: Authentication → Users → Invite/Create manager emails (no public sign-up).

-- Supabase keeps pgcrypto in schema "extensions"
create extension if not exists pgcrypto with schema extensions;

-- ─── Tables ───────────────────────────────────────────────────────────────

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  store_code text not null default '',
  promo_code text not null default '',
  created_at timestamptz not null default now()
);

create table public.store_members (
  store_id uuid not null references public.stores (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'manager' check (role in ('manager')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  promo_code text not null default '',
  name text not null,
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.store_settings (
  store_id uuid primary key references public.stores (id) on delete cascade,
  system_pin_hash text not null,
  master_pin_hash text not null,
  promo_head_name text not null default 'Ms. Helen',
  sender_email text not null default '',
  recipient_email text not null default '',
  smtp_app_password text not null default '',
  updated_at timestamptz not null default now()
);

create table public.sales_entries (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete restrict,
  employee_name text not null,
  sale_date date not null,
  week_key text not null,
  status text not null check (status in ('OPEN', 'CLOSED')),
  grand_total numeric(12, 2) not null default 0,
  manual_total numeric(12, 2),
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, employee_id, sale_date)
);

create table public.sales_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  entry_id uuid not null references public.sales_entries (id) on delete cascade,
  barcode text not null,
  price numeric(12, 2) not null,
  discount numeric(5, 2) not null default 0,
  quantity int not null default 1,
  line_total numeric(12, 2) not null,
  sort_order int not null default 0
);

create table public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete restrict,
  sale_date date not null,
  system_total numeric(12, 2) not null,
  actual_cash numeric(12, 2) not null,
  status text not null check (status in ('MATCH', 'NOT MATCH')),
  created_at timestamptz not null default now(),
  unique (store_id, employee_id, sale_date)
);

create index sales_entries_store_date_idx on public.sales_entries (store_id, sale_date);
create index sales_items_entry_idx on public.sales_items (entry_id);
create index reconciliations_store_date_idx on public.reconciliations (store_id, sale_date);
create index employees_store_idx on public.employees (store_id);
create index store_members_user_idx on public.store_members (user_id);

-- ─── Helpers ────────────────────────────────────────────────────────────

create or replace function public.is_store_member(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.store_members m
    where m.store_id = p_store_id
      and m.user_id = auth.uid()
  );
$$;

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

revoke all on function public.verify_store_pin(uuid, text, text) from public;
grant execute on function public.verify_store_pin(uuid, text, text) to authenticated;

revoke all on function public.set_store_pins(uuid, text, text) from public;
grant execute on function public.set_store_pins(uuid, text, text) to authenticated;

revoke all on function public.is_store_member(uuid) from public;
grant execute on function public.is_store_member(uuid) to authenticated;

-- ─── RLS ────────────────────────────────────────────────────────────────

alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.employees enable row level security;
alter table public.store_settings enable row level security;
alter table public.sales_entries enable row level security;
alter table public.sales_items enable row level security;
alter table public.reconciliations enable row level security;

-- stores: members can read; no client insert (seed via SQL / service role)
create policy stores_select on public.stores
  for select to authenticated
  using (public.is_store_member(id));

create policy stores_update on public.stores
  for update to authenticated
  using (public.is_store_member(id))
  with check (public.is_store_member(id));

-- members: see own memberships only
create policy members_select on public.store_members
  for select to authenticated
  using (user_id = auth.uid());

-- employees
create policy employees_select on public.employees
  for select to authenticated
  using (public.is_store_member(store_id));

create policy employees_insert on public.employees
  for insert to authenticated
  with check (public.is_store_member(store_id));

create policy employees_update on public.employees
  for update to authenticated
  using (public.is_store_member(store_id))
  with check (public.is_store_member(store_id));

create policy employees_delete on public.employees
  for delete to authenticated
  using (public.is_store_member(store_id));

-- settings: never expose hash columns to client via a view? 
-- Hashes are OK behind RLS (member-only); verify uses security definer.
-- Still hide hashes from accidental UI by selecting only non-hash cols in app.
create policy settings_select on public.store_settings
  for select to authenticated
  using (public.is_store_member(store_id));

create policy settings_update on public.store_settings
  for update to authenticated
  using (public.is_store_member(store_id))
  with check (public.is_store_member(store_id));

-- sales_entries
create policy sales_select on public.sales_entries
  for select to authenticated
  using (public.is_store_member(store_id));

create policy sales_insert on public.sales_entries
  for insert to authenticated
  with check (public.is_store_member(store_id));

create policy sales_update on public.sales_entries
  for update to authenticated
  using (public.is_store_member(store_id))
  with check (public.is_store_member(store_id));

create policy sales_delete on public.sales_entries
  for delete to authenticated
  using (public.is_store_member(store_id));

-- sales_items
create policy items_select on public.sales_items
  for select to authenticated
  using (public.is_store_member(store_id));

create policy items_insert on public.sales_items
  for insert to authenticated
  with check (public.is_store_member(store_id));

create policy items_update on public.sales_items
  for update to authenticated
  using (public.is_store_member(store_id))
  with check (public.is_store_member(store_id));

create policy items_delete on public.sales_items
  for delete to authenticated
  using (public.is_store_member(store_id));

-- reconciliations
create policy recon_select on public.reconciliations
  for select to authenticated
  using (public.is_store_member(store_id));

create policy recon_insert on public.reconciliations
  for insert to authenticated
  with check (public.is_store_member(store_id));

create policy recon_update on public.reconciliations
  for update to authenticated
  using (public.is_store_member(store_id))
  with check (public.is_store_member(store_id));

create policy recon_delete on public.reconciliations
  for delete to authenticated
  using (public.is_store_member(store_id));

-- ─── Seed (separate file) ───────────────────────────────────────────────
-- schema.sql only creates tables. To see stores in the app, also run:
--   supabase/seed.sql
-- (set your manager email inside that file first)
