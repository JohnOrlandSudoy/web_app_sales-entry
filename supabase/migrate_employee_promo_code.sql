-- Per-promo (salesman) promo_code column
-- Store code stays on stores.store_code (general).
-- Run in Supabase SQL Editor.

alter table public.employees
  add column if not exists promo_code text not null default '';

-- Optional: split legacy "18897_Howard Lee" names into code + name
update public.employees
set
  promo_code = split_part(name, '_', 1),
  name = substring(name from position('_' in name) + 1)
where promo_code = ''
  and position('_' in name) > 1;
