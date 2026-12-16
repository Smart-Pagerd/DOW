-- Clientes · datos completos (ejecutar una sola vez en Supabase: SQL Editor > New query > Run)
-- Agrega las columnas nuevas a la tabla "clientes" que ya existe.
alter table public.clientes add column if not exists owner   text not null default '';
alter table public.clientes add column if not exists cedula  text not null default '';
alter table public.clientes add column if not exists address text not null default '';
alter table public.clientes add column if not exists email   text not null default '';
alter table public.clientes add column if not exists phone   text not null default '';
