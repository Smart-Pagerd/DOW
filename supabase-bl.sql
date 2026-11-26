-- House BL · tabla nueva (ejecutar una sola vez en Supabase: SQL Editor > New query > Run)
create table if not exists public.house_bls (
  id          text primary key,
  bl_no       text default '',
  consignee   text default '',
  date        date,
  data        jsonb not null default '{}'::jsonb,
  created_at  bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at  bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create index if not exists house_bls_created_idx on public.house_bls (created_at desc);

alter table public.house_bls enable row level security;

drop policy if exists "bl_select" on public.house_bls;
drop policy if exists "bl_insert" on public.house_bls;
drop policy if exists "bl_update" on public.house_bls;
drop policy if exists "bl_delete" on public.house_bls;
create policy "bl_select" on public.house_bls for select to anon using (true);
create policy "bl_insert" on public.house_bls for insert to anon with check (true);
create policy "bl_update" on public.house_bls for update to anon using (true) with check (true);
create policy "bl_delete" on public.house_bls for delete to anon using (true);
