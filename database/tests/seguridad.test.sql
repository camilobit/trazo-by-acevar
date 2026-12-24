-- Pruebas de 03_seguridad.sql y 04_publico.sql. Ejecutar DESPUÉS de tests/obras.test.sql (reutiliza sus datos)
-- y de aplicar 03_seguridad.sql y 04_publico.sql.
\set ON_ERROR_STOP on
\set A '\'10000000-0000-0000-0000-0000000000a1\''
\set R '\'10000000-0000-0000-0000-0000000000e1\''
\set X '\'10000000-0000-0000-0000-0000000000f1\''
\set N '\'10000000-0000-0000-0000-0000000000d1\''
\set I '\'10000000-0000-0000-0000-0000000000d2\''
reset role;
create or replace function t.claims_rol(u text, r text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u, ''), false);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', r)::text, false);
end $$;
grant execute on function t.claims_rol(text, text) to anon, authenticated;

-- 1. Registrarse con un correo invitado ya NO da acceso ─────────────────
select t.claims(:A); set role authenticated;
create temp table tok as select obras.invitar((select id from t.v where k='p1'), 'nueva@cliente.co', 'cliente') ->> 'token' as token;
reset role;
select t.ok((select length(token) = 64 from tok), 'la invitación devuelve un enlace de 64 caracteres');
select t.ok((select count(*) from obras.invitaciones where token_hash = (select token from tok)) = 0, 'el enlace no se guarda en claro, solo su huella');
-- Alguien registra primero ese correo (con la confirmación apagada) y no recibe nada.
insert into auth.users (id, email, email_confirmed_at) values (:I, 'nueva@cliente.co', now());
select t.ok(not exists (select 1 from obras.miembros where user_id = :I), 'registrarse con el correo invitado no da acceso sin el enlace');
select t.claims(:I); set role authenticated;
select t.ok(jsonb_array_length(obras.mi_cuenta() -> 'obras') = 0, 'mi_cuenta ya no aplica invitaciones por correo');
select t.err($$select obras.aceptar_invitacion('0000000000000000000000000000000000000000000000000000000000000000')$$, 'INVITACION_INVALIDA');
select t.err($$select obras.aceptar_invitacion('no-es-token')$$, 'INVITACION_INVALIDA');
reset role;
-- Con el enlace, pero desde OTRA cuenta: rechazado.
select t.claims(:X); set role authenticated;
select t.err(format('select obras.aceptar_invitacion(%L)', (select token from tok)), 'CORREO_DISTINTO');
reset role;
-- La cuenta del correo invitado, con el enlace: entra.
select t.claims(:I); set role authenticated;
select t.ok((obras.aceptar_invitacion((select token from tok)) ->> 'rol') = 'cliente', 'con el enlace y la cuenta correcta queda como cliente');
select t.ok(jsonb_array_length(obras.mi_cuenta() -> 'obras') = 1, 'ya ve su obra');
select t.err(format('select obras.aceptar_invitacion(%L)', (select token from tok)), 'INVITACION_INVALIDA');
reset role;
-- Enlace vencido
select t.claims(:A); set role authenticated;
create temp table tok2 as select obras.invitar((select id from t.v where k='p2'), 'extrano@x.co', 'residente') ->> 'token' as token;
reset role;
update obras.invitaciones set expira = now() - interval '1 minute' where email = 'extrano@x.co';
select t.claims(:X); set role authenticated;
select t.err(format('select obras.aceptar_invitacion(%L)', (select token from tok2)), 'INVITACION_VENCIDA');
select t.err($$select obras.invitar((select id from t.v where k='p2'), 'a@b.co', 'cliente')$$, 'NO_AUTORIZADO');
reset role;
-- Reenviar crea un enlace nuevo e invalida el anterior
select t.claims(:A); set role authenticated;
create temp table tok3 as select obras.invitar((select id from t.v where k='p2'), 'extrano@x.co', 'residente') ->> 'token' as token;
select t.ok((obras.accesos((select id from t.v where k='p2')) -> 'invitaciones' -> 0 ->> 'con_enlace')::boolean, 'la lista indica que la invitación tiene enlace vigente');
reset role;
select t.claims(:X); set role authenticated;
select t.err(format('select obras.aceptar_invitacion(%L)', (select token from tok2)), 'INVITACION_INVALIDA');
select t.ok((obras.aceptar_invitacion((select token from tok3)) ->> 'rol') = 'residente', 'el enlace nuevo sí funciona');
reset role;

-- 2. total_corte solo para quien ve el corte ─────────────────────────────
create temp table c1 as select id from obras.cortes where proyecto_id = (select id from t.v where k='p1') order by numero limit 1;
grant select on c1 to authenticated;
select t.claims(:A); set role authenticated;
select t.ok(obras.total_corte((select id from c1)) > 0, 'el admin ve el total del corte');
reset role; select t.claims(:R); set role authenticated;
select t.ok(obras.total_corte((select id from c1)) is null, 'el residente no obtiene el total aunque conozca el id');
reset role; select t.claims(:N); set role authenticated;
select t.ok(obras.total_corte((select id from c1)) is null, 'una cuenta ajena no obtiene el total');
reset role; select t.claims(:I); set role authenticated;
select t.ok(obras.total_corte((select id from c1)) > 0, 'el cliente de la obra sí lo ve');
reset role;

-- 3. Límite del formulario público ─────────────────────────────────────
select t.claims_rol(null, 'anon'); set role anon;
insert into obras.solicitudes (nombre, telefono, ciudad) values ('Spam', '3110000000', 'Bogotá');
insert into obras.solicitudes (nombre, telefono, ciudad) values ('Spam', '3110000000', 'Bogotá');
insert into obras.solicitudes (nombre, telefono, ciudad) values ('Spam', '3110000000', 'Bogotá');
select t.err($$insert into obras.solicitudes (nombre, telefono, ciudad) values ('Spam', '3110000000', 'Bogotá')$$, 'DEMASIADOS_INTENTOS');
reset role;
select t.ok((select count(*) from obras.solicitudes where telefono = '3110000000') = 3, 'un mismo celular solo deja 3 solicitudes al día');

-- 4. Límites de archivos ─────────────────────────────────────────────────
select t.ok((select file_size_limit = 52428800 and not ('image/svg+xml' = any(allowed_mime_types)) and not ('text/html' = any(allowed_mime_types)) from storage.buckets where id = 'obras'), 'bucket obras: 50 MB y sin HTML ni SVG');

-- 5. Borrado de archivos ─────────────────────────────────────────────────
select t.claims(:A); set role authenticated;
insert into storage.objects (bucket_id, name) values ('obras', (select id::text from t.v where k='p1') || '/del-admin.jpg');
reset role; select t.claims(:R); set role authenticated;
insert into storage.objects (bucket_id, name) values ('obras', (select id::text from t.v where k='p1') || '/del-residente.jpg');
delete from storage.objects where name like '%/del-admin.jpg';
delete from storage.objects where name like '%/del-residente.jpg';
reset role;
select t.ok(exists (select 1 from storage.objects where name like '%/del-admin.jpg'), 'el residente no puede borrar fotos que subió otro');
select t.ok(not exists (select 1 from storage.objects where name like '%/del-residente.jpg'), 'el residente sí borra las suyas');

-- 6. Cifras públicas (04_publico.sql) ────────────────────────────────────
reset role; set role anon;
select t.ok(obras.cifras() ? 'obras_terminadas' and not (obras.cifras()::text ~* 'laura|cliente|valor|precio'), 'cifras públicas sin datos personales ni dinero');
reset role;
