-- Device-parity: store Gmail App Password per store (like SD settings on JC3248).
-- Run once in Supabase SQL Editor if store_settings already exists without this column.

alter table public.store_settings
  add column if not exists smtp_app_password text not null default '';
