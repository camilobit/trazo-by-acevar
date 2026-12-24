-- =====================================================================
-- Trazo by ACEVAR — 03 · Seguridad (auditoría dic. 2026)
--
--   1. Invitaciones por ENLACE DE UN SOLO USO. Antes, una cuenta nueva con el
--      correo invitado recibía acceso automáticamente: si alguien registraba
--      primero el correo de tu cliente (con la confirmación de correo apagada)
--      veía su obra. Ahora hace falta el enlace que tú envías y que la cuenta
--      tenga ese mismo correo. El enlace vence en 14 días.
--   2. total_corte() ya no responde a quien no puede ver ese corte.
--   3. Límite de solicitudes del formulario público (anti-spam).
--   4. Archivos: tamaño máximo y tipos permitidos por bucket (sin HTML ni SVG).
--   5. Un residente solo borra los archivos que él mismo subió (las fotos son evidencia).
--
-- Ejecutar una vez, después de 02_obras.sql. Todo en una transacción.
-- =====================================================================

begin;

do $$ begin
  if to_regnamespace('obras') is null then
    raise exception 'FALTA_02: ejecuta antes 02_obras.sql';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'obras' and table_name = 'invitaciones' and column_name = 'token_hash') then
    raise exception 'YA_APLICADO: 03_seguridad.sql ya se ejecutó en esta base';
  end if;
end $$;

-- ───────────── 1. Invitaciones por enlace ─────────────
alter table obras.invitaciones
  add column token_hash text,
  add column expira timestamptz not null default now() + interval '14 days',
  add column creado_por uuid references auth.users(id) on delete set null;
create unique index invitaciones_token_uk on obras.invitaciones (token_hash) where token_hash is not null;
-- Las invitaciones viejas no tienen enlace: quedan en la lista y se reenvían con "Nuevo enlace".

-- Usuario nuevo: solo se crea su perfil. El acceso llega únicamente con el enlace.
create or replace function obras.trg_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  insert into obras.perfiles (id, email, nombre)
  values (new.id, lower(coalesce(new.email, '')), nullif(left(new.raw_user_meta_data ->> 'nombre', 120), ''))
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function obras.mi_cuenta() returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_uid uuid := auth.uid(); v_email text;
begin
  if v_uid is null then raise exception 'NO_AUTORIZADO: inicia sesión'; end if;
  select email into v_email from auth.users where id = v_uid;
  insert into obras.perfiles (id, email) values (v_uid, lower(coalesce(v_email, ''))) on conflict (id) do nothing;
  return jsonb_build_object(
    'es_admin', public.es_admin(),
    'perfil', (select to_jsonb(p) from obras.perfiles p where id = v_uid),
    'obras', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'nombre', pr.nombre, 'codigo', pr.codigo, 'rol', m.rol) order by pr.creado desc)
                       from obras.miembros m join obras.proyectos pr on pr.id = m.proyecto_id where m.user_id = v_uid), '[]'::jsonb)
  );
end $$;

create or replace function obras.hash_token(p text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(p, ''), 'UTF8')), 'hex') $$;

-- Crea (o renueva) la invitación y devuelve el enlace UNA sola vez. Solo se guarda su huella.
drop function if exists obras.invitar(uuid, text, text);
create function obras.invitar(p_proyecto uuid, p_email text, p_rol text) returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
        v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
        v_expira timestamptz := now() + interval '14 days';
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 160 then raise exception 'CORREO_INVALIDO: revisa el correo'; end if;
  if p_rol not in ('cliente', 'residente') then raise exception 'ROL_INVALIDO: el rol debe ser cliente o residente'; end if;
  if not exists (select 1 from obras.proyectos where id = p_proyecto) then raise exception 'PROYECTO_INVALIDO: el proyecto no existe'; end if;
  insert into obras.invitaciones (proyecto_id, email, rol, token_hash, expira, creado_por)
  values (p_proyecto, v_email, p_rol, obras.hash_token(v_token), v_expira, auth.uid())
  on conflict (proyecto_id, email) do update
    set rol = excluded.rol, token_hash = excluded.token_hash, expira = excluded.expira, creado_por = excluded.creado_por, creado = now();
  return jsonb_build_object('estado', 'invitado', 'token', v_token, 'expira', v_expira, 'email', v_email);
end $$;

-- La persona abre el enlace con su sesión iniciada. Debe ser la cuenta del correo invitado.
create or replace function obras.aceptar_invitacion(p_token text) returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_uid uuid := auth.uid(); v_email text; i obras.invitaciones;
begin
  if v_uid is null then raise exception 'NO_AUTORIZADO: inicia sesión para aceptar la invitación'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'INVITACION_INVALIDA: el enlace no es válido'; end if;
  select * into i from obras.invitaciones where token_hash = obras.hash_token(p_token) for update;
  if i.id is null then raise exception 'INVITACION_INVALIDA: el enlace no es válido o ya se usó'; end if;
  if i.expira < now() then raise exception 'INVITACION_VENCIDA: el enlace venció; pide uno nuevo'; end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  if v_email is distinct from i.email then
    raise exception 'CORREO_DISTINTO: esta invitación es para %; entra con esa cuenta',
      regexp_replace(i.email, '^(.)[^@]*', '\1•••');
  end if;
  insert into obras.perfiles (id, email) values (v_uid, v_email) on conflict (id) do nothing;
  insert into obras.miembros (proyecto_id, user_id, rol) values (i.proyecto_id, v_uid, i.rol)
    on conflict (proyecto_id, user_id) do update set rol = excluded.rol;
  delete from obras.invitaciones where id = i.id;
  return jsonb_build_object('proyecto_id', i.proyecto_id, 'rol', i.rol);
end $$;

create or replace function obras.accesos(p_proyecto uuid) returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  return jsonb_build_object(
    'miembros', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'rol', m.rol, 'email', pf.email, 'nombre', pf.nombre, 'telefono', pf.telefono) order by m.creado)
                          from obras.miembros m left join obras.perfiles pf on pf.id = m.user_id where m.proyecto_id = p_proyecto), '[]'::jsonb),
    'invitaciones', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'rol', i.rol, 'creado', i.creado,
                                'expira', i.expira, 'con_enlace', i.token_hash is not null, 'vencida', i.expira < now()) order by i.creado)
                              from obras.invitaciones i where i.proyecto_id = p_proyecto), '[]'::jsonb)
  );
end $$;

-- ───────────── 2. total_corte solo para quien puede ver el corte ─────────────
create or replace function obras.total_corte(p_corte uuid) returns numeric
language sql stable security definer set search_path = obras, public as $$
  select case when exists (select 1 from obras.cortes c where c.id = p_corte and (public.es_admin() or obras.es_cliente(c.proyecto_id)))
    then (select coalesce(round(sum(a.cantidad * (i.vr_mano_obra + i.vr_material))), 0)
          from obras.avances a join obras.items i on i.id = a.item_id where a.corte_id = p_corte)
  end
$$;

-- El estado de pago de un corte se recalcula sin depender de quién dispara el cambio.
create or replace function obras.fn_estado_pago_corte(p_corte uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_total numeric; v_pagado numeric;
begin
  if p_corte is null then return; end if;
  select coalesce(round(sum(a.cantidad * (i.vr_mano_obra + i.vr_material))), 0) into v_total
    from obras.avances a join obras.items i on i.id = a.item_id where a.corte_id = p_corte;
  select coalesce(sum(valor), 0) into v_pagado from obras.pagos where corte_id = p_corte;
  update obras.cortes
     set estado = case when v_total > 0 and v_pagado >= v_total then 'pagado' else 'aprobado' end
   where id = p_corte and estado in ('aprobado', 'pagado');
end $$;

-- ───────────── 3. Límite del formulario público ─────────────
-- Aplica a lo que llega por la API (con JWT anon o de usuario). No aplica al equipo ni a la llave de servicio.
create or replace function obras.trg_solicitud_limite() returns trigger
language plpgsql security definer set search_path = obras, public as $$
declare rol text := auth.jwt() ->> 'role';
begin
  if rol is null or rol = 'service_role' or public.es_admin() then return new; end if;
  if (select count(*) from obras.solicitudes where telefono = new.telefono and creado > now() - interval '24 hours') >= 3 then
    raise exception 'DEMASIADOS_INTENTOS: ya recibimos tu solicitud; te contactaremos pronto';
  end if;
  if (select count(*) from obras.solicitudes where creado > now() - interval '1 hour') >= 40 then
    raise exception 'DEMASIADOS_INTENTOS: intenta de nuevo en un rato o escríbenos por WhatsApp';
  end if;
  return new;
end $$;
create trigger trg_solicitud_limite before insert on obras.solicitudes
  for each row execute function obras.trg_solicitud_limite();

-- ───────────── 4. Límites de archivos por bucket ─────────────
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    update storage.buckets set file_size_limit = 52428800,  -- 50 MB (máximo del plan gratis)
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','image/heic','image/heif',
                                 'video/mp4','video/quicktime','video/webm','application/pdf','application/octet-stream']
      where id = 'obras';
    update storage.buckets set file_size_limit = 52428800,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif',
                                 'video/mp4','video/webm','application/octet-stream']
      where id = 'publico';
  else
    raise notice 'storage.buckets no tiene límites configurables aquí: ponlos en Storage > bucket > Edit';
  end if;
end $$;

-- ───────────── 5. Borrado de archivos: admin, o el residente que lo subió ─────────────
drop policy if exists obras_borra on storage.objects;
create policy obras_borra on storage.objects for delete to authenticated
  using (
    (bucket_id = 'obras' and (public.es_admin() or (owner = auth.uid() and obras.es_equipo(obras.proyecto_de_ruta(name)))))
    or (bucket_id = 'publico' and public.es_admin())
  );

-- ───────────── Permisos ─────────────
revoke all on function obras.hash_token(text), obras.trg_solicitud_limite() from public, anon, authenticated;
revoke all on function obras.invitar(uuid, text, text), obras.aceptar_invitacion(text) from public, anon;
grant execute on function obras.invitar(uuid, text, text), obras.aceptar_invitacion(text) to authenticated;
grant execute on all functions in schema obras to service_role;

notify pgrst, 'reload schema';
commit;
