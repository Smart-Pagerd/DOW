-- Operaciones y documentos · ejecutar una sola vez en Supabase (SQL Editor > New query > Run)

-- 1) Operaciones (la tabla tipo Excel de coordinaciones)
create table if not exists public.operaciones (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  created_at  bigint not null default (extract(epoch from now()) * 1000)::bigint,
  updated_at  bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create index if not exists operaciones_updated_idx on public.operaciones (updated_at desc);

-- 2) Documentos de cada operación (los archivos van en Storage)
create table if not exists public.documentos (
  id            text primary key,
  operacion_id  text not null,
  name          text not null,
  tipo          text default 'Otro',
  size          bigint default 0,
  mime          text default '',
  path          text not null,
  created_at    bigint not null default (extract(epoch from now()) * 1000)::bigint
);
create index if not exists documentos_operacion_idx on public.documentos (operacion_id);

-- 3) Seguridad de las tablas (mismo criterio que el resto: acceso con la clave pública)
alter table public.operaciones enable row level security;
alter table public.documentos  enable row level security;

drop policy if exists "op_select" on public.operaciones;  drop policy if exists "op_insert" on public.operaciones;
drop policy if exists "op_update" on public.operaciones;  drop policy if exists "op_delete" on public.operaciones;
create policy "op_select" on public.operaciones for select to anon using (true);
create policy "op_insert" on public.operaciones for insert to anon with check (true);
create policy "op_update" on public.operaciones for update to anon using (true) with check (true);
create policy "op_delete" on public.operaciones for delete to anon using (true);

drop policy if exists "doc_select" on public.documentos;  drop policy if exists "doc_insert" on public.documentos;
drop policy if exists "doc_update" on public.documentos;  drop policy if exists "doc_delete" on public.documentos;
create policy "doc_select" on public.documentos for select to anon using (true);
create policy "doc_insert" on public.documentos for insert to anon with check (true);
create policy "doc_update" on public.documentos for update to anon using (true) with check (true);
create policy "doc_delete" on public.documentos for delete to anon using (true);

-- 4) Almacenamiento de archivos (bucket "documentos", límite 50 MB por archivo)
insert into storage.buckets (id, name, public, file_size_limit)
values ('documentos', 'documentos', true, 52428800)
on conflict (id) do update set public = true, file_size_limit = 52428800;

drop policy if exists "docs_read"   on storage.objects;  drop policy if exists "docs_insert" on storage.objects;
drop policy if exists "docs_update" on storage.objects;  drop policy if exists "docs_delete" on storage.objects;
create policy "docs_read"   on storage.objects for select to anon using (bucket_id = 'documentos');
create policy "docs_insert" on storage.objects for insert to anon with check (bucket_id = 'documentos');
create policy "docs_update" on storage.objects for update to anon using (bucket_id = 'documentos') with check (bucket_id = 'documentos');
create policy "docs_delete" on storage.objects for delete to anon using (bucket_id = 'documentos');
