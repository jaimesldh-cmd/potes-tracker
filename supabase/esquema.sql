-- Potes Tracker: cuentas del grupo y fotos privadas.
-- Se pega entero en Supabase → SQL Editor → «Run». Se puede ejecutar más de una vez.
-- El código del grupo NO va aquí (el repositorio es público): se pone aparte, ver README.

-- ---------- Miembros del grupo ----------

create table if not exists public.miembros (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 40),
  creado timestamptz not null default now()
);

-- Código del grupo: tabla sin ninguna regla de acceso, así nadie la puede leer desde la app.
create table if not exists public.codigo_grupo (
  codigo text not null
);

alter table public.miembros enable row level security;
alter table public.codigo_grupo enable row level security;

-- ¿Quien pregunta es del grupo?
create or replace function public.es_miembro()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.miembros where id = auth.uid());
$$;

-- Unirse al grupo con el código. Devuelve true si el código es bueno.
create or replace function public.unirse_al_grupo(codigo text, nombre text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return false;
  end if;
  if not exists (select 1 from public.codigo_grupo c where c.codigo = trim(unirse_al_grupo.codigo)) then
    return false;
  end if;
  insert into public.miembros (id, nombre)
  values (auth.uid(), trim(unirse_al_grupo.nombre))
  on conflict (id) do update set nombre = excluded.nombre;
  return true;
end;
$$;

revoke all on function public.unirse_al_grupo(text, text) from public, anon;
grant execute on function public.unirse_al_grupo(text, text) to authenticated;
revoke all on function public.es_miembro() from public, anon;
grant execute on function public.es_miembro() to authenticated;

drop policy if exists "miembros: los del grupo se ven" on public.miembros;
create policy "miembros: los del grupo se ven" on public.miembros
  for select to authenticated using (public.es_miembro());

drop policy if exists "miembros: cada uno cambia su nombre" on public.miembros;
create policy "miembros: cada uno cambia su nombre" on public.miembros
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ---------- Fotos ----------

create table if not exists public.fotos (
  id uuid primary key default gen_random_uuid(),
  autor uuid not null default auth.uid() references public.miembros (id) on delete cascade,
  ruta text not null,
  km double precision,
  lat double precision,
  lon double precision,
  -- Cuándo se hizo la foto (EXIF), si se sabe.
  fecha timestamptz,
  -- Cómo se situó en la ruta: 'gps' (de la foto), 'hora' (frente al GPX) o 'mano'.
  como text not null check (como in ('gps', 'hora', 'mano')),
  archivo text not null,
  miniatura text not null,
  ancho integer,
  alto integer,
  nota text check (nota is null or length(nota) <= 300),
  creada timestamptz not null default now()
);

create index if not exists fotos_ruta on public.fotos (ruta, km);

alter table public.fotos enable row level security;

drop policy if exists "fotos: las ve el grupo" on public.fotos;
create policy "fotos: las ve el grupo" on public.fotos
  for select to authenticated using (public.es_miembro());

drop policy if exists "fotos: cada uno sube las suyas" on public.fotos;
create policy "fotos: cada uno sube las suyas" on public.fotos
  for insert to authenticated with check (public.es_miembro() and autor = auth.uid());

drop policy if exists "fotos: cada uno cambia las suyas" on public.fotos;
create policy "fotos: cada uno cambia las suyas" on public.fotos
  for update to authenticated using (autor = auth.uid()) with check (autor = auth.uid());

drop policy if exists "fotos: cada uno borra las suyas" on public.fotos;
create policy "fotos: cada uno borra las suyas" on public.fotos
  for delete to authenticated using (autor = auth.uid());

-- ---------- Almacén privado de las fotos ----------
-- Una carpeta por persona: <id de la persona>/<archivo>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];

drop policy if exists "almacén: las ve el grupo" on storage.objects;
create policy "almacén: las ve el grupo" on storage.objects
  for select to authenticated using (bucket_id = 'fotos' and public.es_miembro());

drop policy if exists "almacén: cada uno sube a su carpeta" on storage.objects;
create policy "almacén: cada uno sube a su carpeta" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'fotos' and public.es_miembro() and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "almacén: cada uno borra lo suyo" on storage.objects;
create policy "almacén: cada uno borra lo suyo" on storage.objects
  for delete to authenticated using (
    bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text
  );
