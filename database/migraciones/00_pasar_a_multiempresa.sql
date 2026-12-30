-- =====================================================================
-- Trazo by ACEVAR — Paso a la versión multiempresa (diciembre 2026)
--
-- SOLO para el proyecto de Supabase de Trazo que ya tiene la versión anterior
-- (01_base + 02_obras + 03_seguridad + 04_publico).
--
-- BORRA todos los datos de obras: obras, presupuestos, avances, cortes, pagos,
-- costos, bitácora, solicitudes y accesos. Se usa porque todavía no hay obras
-- reales. NO borra las cuentas de usuario ni public.admins (superadmin).
--
-- Orden completo:
--   1. Este archivo
--   2. 02_trazo.sql
--   3. 03_publico.sql
-- Los archivos de prueba que hayan quedado en Storage (buckets obras y publico)
-- no se borran desde SQL: vacía esas carpetas en Storage si quieres limpiarlos.
-- =====================================================================

do $$
declare n int;
begin
  if to_regnamespace('obras') is null then
    raise notice 'No hay esquema obras: no hay nada que migrar. Sigue con 02_trazo.sql.';
    return;
  end if;
  if to_regclass('obras.empresas') is not null then
    raise exception 'YA_MULTIEMPRESA: esta base ya tiene la versión multiempresa. No ejecutes este archivo.';
  end if;
  execute 'select count(*) from obras.proyectos' into n;
  if n > 20 then
    raise exception 'DEMASIADAS_OBRAS: hay % obras. Este paso borra todo; si son reales, detente y haz un respaldo.', n;
  end if;
end $$;

begin;
drop trigger if exists obras_nuevo_usuario on auth.users;
drop policy if exists obras_lee on storage.objects;
drop policy if exists obras_sube on storage.objects;
drop policy if exists obras_actualiza on storage.objects;
drop policy if exists obras_borra on storage.objects;
drop schema if exists obras cascade;
commit;
