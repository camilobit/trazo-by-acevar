-- =====================================================================
-- Trazo by ACEVAR — 03 · Cifras públicas
-- Conteos de la empresa del sitio para la web de Trazo y la de ACEVAR GROUP.
-- Sin nombres ni dinero, y sin datos de las demás empresas de la plataforma.
-- Se llama sin sesión: POST /rest/v1/rpc/cifras con el encabezado Content-Profile: obras
-- =====================================================================
begin;
create or replace function obras.cifras() returns jsonb
language sql stable security definer set search_path = obras, public as $$
  select jsonb_build_object(
    'obras_terminadas',   count(*) filter (where estado = 'terminada'),
    'obras_en_ejecucion', count(*) filter (where estado = 'ejecucion'),
    'm2_intervenidos',    coalesce(round(sum(area) filter (where estado = 'terminada')), 0),
    'ciudades',           coalesce((select jsonb_agg(distinct ciudad order by ciudad) from obras.proyectos
                                     where empresa_id = obras.empresa_sitio() and estado in ('ejecucion', 'terminada')), '[]'::jsonb))
  from obras.proyectos
  where empresa_id = obras.empresa_sitio() and estado in ('ejecucion', 'terminada')
$$;
revoke all on function obras.cifras() from public;
grant execute on function obras.cifras() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
