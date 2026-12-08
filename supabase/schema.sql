-- =====================================================================
-- INVENTARIO DE ACTIVOS FIJOS - Esquema de base de datos (Supabase)
-- Ejecutar completo en: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- 1) Tabla principal ---------------------------------------------------
create table if not exists public.activos (
  id                uuid primary key default gen_random_uuid(),
  codigo            text not null unique check (codigo ~ '^[A-Za-z0-9_-]+$'),
  nombre            text not null,
  categoria         text,
  marca             text,
  modelo            text,
  numero_serie      text,
  descripcion       text,
  ubicacion         text,
  responsable       text,
  fecha_adquisicion date,
  valor_adquisicion numeric(14,2),
  estado            text not null default 'Bueno'
                    check (estado in ('Bueno','Regular','Malo','En mantenimiento')),
  foto_url          text,
  foto_path         text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists activos_nombre_idx on public.activos (lower(nombre));
create index if not exists activos_categoria_idx on public.activos (categoria);
create index if not exists activos_estado_idx on public.activos (estado);

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists activos_updated_at on public.activos;
create trigger activos_updated_at before update on public.activos
for each row execute function public.set_updated_at();

-- 2) Administradores ---------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;

drop policy if exists "admin lee su propia fila" on public.admins;
create policy "admin lee su propia fila" on public.admins
  for select to authenticated using (user_id = auth.uid());

create or replace function public.is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 3) Seguridad (RLS) de la tabla activos -------------------------------
-- Cualquiera puede LEER (fichas públicas). Solo el administrador escribe.
alter table public.activos enable row level security;

drop policy if exists "lectura publica" on public.activos;
create policy "lectura publica" on public.activos
  for select to anon, authenticated using (true);

drop policy if exists "admin inserta" on public.activos;
create policy "admin inserta" on public.activos
  for insert to authenticated with check (public.is_admin());

drop policy if exists "admin actualiza" on public.activos;
create policy "admin actualiza" on public.activos
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin elimina" on public.activos;
create policy "admin elimina" on public.activos
  for delete to authenticated using (public.is_admin());

-- 4) Almacenamiento persistente de fotografías -------------------------
insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do update set public = true;

drop policy if exists "fotos admin lee" on storage.objects;
create policy "fotos admin lee" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and public.is_admin());

drop policy if exists "fotos admin sube" on storage.objects;
create policy "fotos admin sube" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and public.is_admin());

drop policy if exists "fotos admin actualiza" on storage.objects;
create policy "fotos admin actualiza" on storage.objects
  for update to authenticated
  using (bucket_id = 'fotos' and public.is_admin())
  with check (bucket_id = 'fotos' and public.is_admin());

drop policy if exists "fotos admin elimina" on storage.objects;
create policy "fotos admin elimina" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fotos' and public.is_admin());

-- 5) DESPUÉS de crear tu usuario en Authentication > Users, ejecuta esto
--    (cambia el correo por el tuyo) para convertirlo en administrador:
--
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'admin@tuinstitucion.com';
