-- Potes Tracker: cuentas del grupo y fotos privadas.
-- Se pega entero en Supabase → SQL Editor → «Run». Se puede ejecutar más de una vez.
-- El código del grupo NO va aquí (el repositorio es público): se pone aparte, ver README.

-- ---------- Miembros del grupo ----------

create table if not exists public.miembros (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 40),
  creado timestamptz not null default now()
);
-- El administrador (el dueño de la app): borra fotos de cualquiera, quita gente y cambia el código.
alter table public.miembros add column if not exists admin boolean not null default false;
-- ¿Está dentro del grupo? Al cambiar el código o al quitarle, pasa a false (la fila y sus
-- fotos se quedan) y tiene que volver a poner el código. El administrador siempre está dentro.
alter table public.miembros add column if not exists dentro boolean not null default true;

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
  select exists (select 1 from public.miembros where id = auth.uid() and (dentro or admin));
$$;

-- ¿Quien pregunta es el administrador?
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.miembros where id = auth.uid() and admin);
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
  on conflict (id) do update set nombre = excluded.nombre, dentro = true;  -- «admin» no se toca aquí
  return true;
end;
$$;

-- Administrador: cambiar el código del grupo. Todos menos el administrador se quedan fuera
-- y tienen que poner el código nuevo para volver (sus fotos se quedan).
create or replace function public.cambiar_codigo(nuevo text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_admin() or length(trim(nuevo)) < 4 then
    return false;
  end if;
  delete from public.codigo_grupo where true;
  insert into public.codigo_grupo (codigo) values (trim(nuevo));
  update public.miembros set dentro = false where not admin;
  return true;
end;
$$;

-- Administrador: quitar a alguien del grupo (deja de ver y subir fotos; sus fotos se quedan).
-- Puede volver con el código; para que no vuelva, cambiar también el código.
create or replace function public.quitar_miembro(quien uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_admin() or quien = auth.uid() then
    return false;
  end if;
  update public.miembros set dentro = false where id = quien and not admin;
  return found;
end;
$$;

revoke all on function public.cambiar_codigo(text) from public, anon;
grant execute on function public.cambiar_codigo(text) to authenticated;
revoke all on function public.quitar_miembro(uuid) from public, anon;
grant execute on function public.quitar_miembro(uuid) to authenticated;
revoke all on function public.es_admin() from public, anon;
grant execute on function public.es_admin() to authenticated;
revoke all on function public.unirse_al_grupo(text, text) from public, anon;
grant execute on function public.unirse_al_grupo(text, text) to authenticated;
revoke all on function public.es_miembro() from public, anon;
grant execute on function public.es_miembro() to authenticated;

-- Los proyectos nuevos de Supabase no dan acceso a las tablas por defecto: se da aquí,
-- solo a quien ha entrado con su cuenta; las reglas de abajo deciden qué filas ve cada uno.
grant select, update (nombre) on public.miembros to authenticated;

drop policy if exists "miembros: los del grupo se ven" on public.miembros;
create policy "miembros: los del grupo se ven" on public.miembros
  for select to authenticated using (public.es_miembro());

drop policy if exists "miembros: cada uno cambia su nombre" on public.miembros;
create policy "miembros: cada uno cambia su nombre" on public.miembros
  for update to authenticated using (id = auth.uid())
  with check (id = auth.uid() and admin = (select m.admin from public.miembros m where m.id = auth.uid()));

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

grant select, insert, update, delete on public.fotos to authenticated;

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
  for delete to authenticated using (autor = auth.uid() or public.es_admin());

-- (Va aquí, después de crear la tabla de fotos: la función la usa.)
-- Administrador: cuántas fotos hay y cuánto ocupan (para ver venir el límite del plan gratis).
create or replace function public.espacio_fotos()
returns table (fotos bigint, bytes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.fotos),
    (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects where bucket_id = 'fotos')
  where public.es_admin();
$$;

revoke all on function public.espacio_fotos() from public, anon;
grant execute on function public.espacio_fotos() to authenticated;

-- ---------- Almacén privado de las fotos ----------
-- Una carpeta por persona: <id de la persona>/<archivo>.
-- La «autor» de una foto la pone la base de datos (auth.uid()), no la app.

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
    bucket_id = 'fotos' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin())
  );

-- ---------- Rutas quitadas ----------
-- El administrador puede quitar rutas desde la app (pedido el 12 dic 2026). No se borra el GPX:
-- la ruta se oculta para todos y se puede recuperar. La lista la lee cualquiera, también sin
-- cuenta (solo son nombres de rutas, que ya son públicos); solo el administrador la cambia.
create table if not exists public.rutas_quitadas (
  ruta text primary key,
  quien uuid default auth.uid(),
  cuando timestamptz not null default now()
);

alter table public.rutas_quitadas enable row level security;
grant select on public.rutas_quitadas to anon, authenticated;
grant insert, delete on public.rutas_quitadas to authenticated;

drop policy if exists "rutas quitadas: las ve todo el mundo" on public.rutas_quitadas;
create policy "rutas quitadas: las ve todo el mundo" on public.rutas_quitadas
  for select to anon, authenticated using (true);

drop policy if exists "rutas quitadas: las quita el administrador" on public.rutas_quitadas;
create policy "rutas quitadas: las quita el administrador" on public.rutas_quitadas
  for insert to authenticated with check (public.es_admin());

drop policy if exists "rutas quitadas: las recupera el administrador" on public.rutas_quitadas;
create policy "rutas quitadas: las recupera el administrador" on public.rutas_quitadas
  for delete to authenticated using (public.es_admin());

-- ---------- Nombres de las rutas ----------
-- El administrador cambia el nombre de una ruta desde la app (pedido el 12 dic 2026). El nombre
-- de data/rutas.json queda como el de siempre; este manda. Lo lee cualquiera; solo lo cambia
-- el administrador.
create table if not exists public.nombres_rutas (
  ruta text primary key,
  nombre text not null,
  cuando timestamptz not null default now()
);

alter table public.nombres_rutas enable row level security;
grant select on public.nombres_rutas to anon, authenticated;
grant insert, update, delete on public.nombres_rutas to authenticated;

drop policy if exists "nombres de rutas: los ve todo el mundo" on public.nombres_rutas;
create policy "nombres de rutas: los ve todo el mundo" on public.nombres_rutas
  for select to anon, authenticated using (true);

drop policy if exists "nombres de rutas: los pone el administrador" on public.nombres_rutas;
create policy "nombres de rutas: los pone el administrador" on public.nombres_rutas
  for insert to authenticated with check (public.es_admin());

drop policy if exists "nombres de rutas: los cambia el administrador" on public.nombres_rutas;
create policy "nombres de rutas: los cambia el administrador" on public.nombres_rutas
  for update to authenticated using (public.es_admin()) with check (public.es_admin());

drop policy if exists "nombres de rutas: los quita el administrador" on public.nombres_rutas;
create policy "nombres de rutas: los quita el administrador" on public.nombres_rutas
  for delete to authenticated using (public.es_admin());

-- ---------- Sitios a mano ----------
-- Cualquier cosa del mapa (pueblos, refugios, fuentes, aparcamientos, miradores, teleféricos,
-- cumbres) que alguien del grupo añade en plena ruta, marca como «ya no está» o a la que cambia
-- el nombre (pedido el 12 dic 2026). Los de OpenStreetMap nunca se borran: se ocultan con una marca.
-- El id lo pone el móvil (así, si se sube dos veces al volver la cobertura, no se repite).
-- Lo ve cualquiera (son fuentes y refugios del monte); lo añade alguien del grupo; lo deshace
-- quien lo puso o el administrador.
create table if not exists public.sitios (
  id uuid primary key,
  capa text not null check (capa in ('pueblos', 'refugios', 'agua', 'aparcamientos', 'miradores', 'remontes', 'cumbres')),
  accion text not null check (accion in ('anadido', 'quitado', 'renombrado')),
  lat double precision not null,
  lon double precision not null,
  nombre text,
  -- Si es «quitado» o «renombrado», el sitio que cambia (id de OpenStreetMap, p. ej. n123, o m-<id> si era de los añadidos a mano).
  sitio text,
  autor uuid not null default auth.uid(),
  autor_nombre text,
  cuando timestamptz not null default now()
);

alter table public.sitios enable row level security;
grant select on public.sitios to anon, authenticated;
grant insert, delete on public.sitios to authenticated;

drop policy if exists "sitios: los ve todo el mundo" on public.sitios;
create policy "sitios: los ve todo el mundo" on public.sitios
  for select to anon, authenticated using (true);

drop policy if exists "sitios: los añade el grupo" on public.sitios;
create policy "sitios: los añade el grupo" on public.sitios
  for insert to authenticated with check (public.es_miembro() and autor = auth.uid());

drop policy if exists "sitios: los deshace quien los puso o el administrador" on public.sitios;
create policy "sitios: los deshace quien los puso o el administrador" on public.sitios
  for delete to authenticated using (autor = auth.uid() or public.es_admin());

-- ---------- Despertador ----------
-- El plan gratis se pausa tras 7 días sin actividad. Una tarea de GitHub llama a esta
-- función cada pocos días (sin cuenta, con la clave pública): no devuelve nada privado.
create or replace function public.despertar()
returns text
language sql
stable
as $$ select 'despierto'::text; $$;

grant execute on function public.despertar() to anon, authenticated;
