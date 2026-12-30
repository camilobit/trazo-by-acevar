-- =====================================================================
-- Trazo by ACEVAR — 01 · Base
-- Proyecto de Supabase PROPIO de Trazo (no el de ACEVAR GROUP).
-- Orden: 01_base.sql → (tu cuenta de superadmin) → 02_trazo.sql → 03_publico.sql
-- =====================================================================
begin;

do $$ begin
  if to_regclass('public.admins') is not null then
    raise exception 'YA_APLICADO: public.admins ya existe. ¿Estás en el proyecto de Supabase correcto (el de Trazo)?';
  end if;
end $$;

-- Fecha de hoy en Colombia (cortes, bitácora y vencimientos).
create or replace function public.hoy() returns date
language sql stable as $$ select (now() at time zone 'America/Bogota')::date $$;

-- Superadministradores de la plataforma: crean y suspenden empresas. NO ven obras ni
-- dinero de las empresas (ver 02_trazo.sql). Deben usar verificación en dos pasos.
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  creado timestamptz not null default now()
);
alter table public.admins enable row level security;   -- sin políticas: nadie la lee por la API
revoke all on public.admins from anon, authenticated;

create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

revoke all on function public.hoy(), public.es_admin() from public;
grant execute on function public.hoy(), public.es_admin() to anon, authenticated, service_role;

commit;

-- Superadministrador: crea tu cuenta en el panel (Crear cuenta), confirma el correo y ejecuta,
-- con TU correo, ANTES de 02_trazo.sql (así quedas también como propietario de la empresa Trazo):
--   insert into public.admins (user_id) select id from auth.users where email = 'tu@correo.com';
