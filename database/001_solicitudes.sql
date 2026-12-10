-- OBSOLETO: reemplazado por 002_obras.sql (tabla obras.solicitudes). Se conserva solo como referencia.
-- Ingeniería ACEVAR: solicitudes de visita técnica desde el sitio.
-- Ejecuta este archivo en Supabase > SQL Editor (proyecto nuevo o el que prefieras).
-- El sitio solo puede INSERTAR solicitudes; nadie puede leerlas con la llave pública.

create table if not exists public.solicitudes (
  id          bigint generated always as identity primary key,
  creado      timestamptz not null default now(),
  nombre      text not null check (char_length(nombre) between 1 and 120),
  telefono    text not null check (char_length(telefono) between 7 and 20),
  ciudad      text not null check (char_length(ciudad) <= 60),
  servicio    text check (char_length(servicio) <= 120),
  mensaje     text check (char_length(mensaje) <= 2000),
  origen      text check (char_length(origen) <= 300),
  estado      text not null default 'nueva' check (estado in ('nueva', 'contactada', 'visita', 'cotizada', 'ganada', 'perdida'))
);

alter table public.solicitudes enable row level security;

-- El visitante (rol anon) solo puede crear solicitudes nuevas.
drop policy if exists "anon_inserta" on public.solicitudes;
create policy "anon_inserta" on public.solicitudes
  for insert to anon
  with check (estado = 'nueva');

-- Las solicitudes se leen desde el panel de Supabase (Table Editor),
-- o desde un panel propio con un usuario administrador (fase 2).
