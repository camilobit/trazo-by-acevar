-- Pruebas del control de obra. Ejecutar en una base con los SQL de ACEVAR GROUP
-- (001, 002, 003) y luego 002_obras.sql. Cada comprobación imprime OK o falla.
\set ON_ERROR_STOP on
create schema if not exists t;
create or replace function t.ok(c boolean, msg text) returns void language plpgsql as $$
begin if c is not true then raise exception 'FALLA: %', msg; end if; raise notice 'OK  %', msg; end $$;
create or replace function t.err(q text, esperado text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm like '%' || esperado || '%' then raise notice 'OK  error esperado: %', esperado; return; end if;
    raise exception 'FALLA: error distinto al esperado (%): %', esperado, sqlerrm;
  end;
  raise exception 'FALLA: no hubo error, se esperaba %', esperado;
end $$;
create or replace function t.claims(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u, ''), false);
  perform set_config('request.jwt.claims', case when u is null then '' else json_build_object('sub', u)::text end, false);
end $$;
grant usage on schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;
create table t.v (k text primary key, id uuid);
grant all on t.v to anon, authenticated;

-- Personas
insert into auth.users (id, email) values
 ('10000000-0000-0000-0000-0000000000a1', 'ingeniero@acevar.co'),
 ('10000000-0000-0000-0000-0000000000e1', 'jose@acevar.co'),
 ('10000000-0000-0000-0000-0000000000f1', 'extrano@x.co'),
 ('10000000-0000-0000-0000-0000000000c2', 'otro.cliente@x.co');
insert into public.admins values ('10000000-0000-0000-0000-0000000000a1');
\set A '\'10000000-0000-0000-0000-0000000000a1\''
\set R '\'10000000-0000-0000-0000-0000000000e1\''
\set X '\'10000000-0000-0000-0000-0000000000f1\''
\set C '\'10000000-0000-0000-0000-0000000000c1\''
\set C2 '\'10000000-0000-0000-0000-0000000000c2\''

-- 1. El admin crea obras ─────────────────────────────────────────────
select t.claims(:A); set role authenticated;
insert into obras.proyectos (nombre, ciudad, cliente_nombre, fecha_inicio, fecha_fin_prevista)
values ('Apartamento Chicó', 'Bogotá', 'Laura Pérez', public.hoy() - 10, public.hoy() + 10);
insert into obras.proyectos (nombre, ciudad) values ('Local Villavicencio', 'Villavicencio');
insert into t.v select 'p1', id from obras.proyectos where nombre = 'Apartamento Chicó';
insert into t.v select 'p2', id from obras.proyectos where nombre = 'Local Villavicencio';
select t.ok((select codigo like 'OBR-____-00_' from obras.proyectos where id = (select id from t.v where k = 'p1')), 'el proyecto recibe un código consecutivo');

-- 2. Accesos por correo ─────────────────────────────────────────────
select t.ok(obras.invitar((select id from t.v where k='p1'), 'Laura@Correo.co', 'cliente') = 'invitado', 'cliente sin cuenta queda invitado');
select t.ok(obras.invitar((select id from t.v where k='p1'), 'jose@acevar.co', 'residente') = 'vinculado', 'residente con cuenta queda vinculado de inmediato');
select t.ok(obras.invitar((select id from t.v where k='p2'), 'otro.cliente@x.co', 'cliente') = 'vinculado', 'otro cliente vinculado a la obra 2');
select t.err($$select obras.invitar((select id from t.v where k='p1'), 'no-es-correo', 'cliente')$$, 'CORREO_INVALIDO');
reset role;
insert into auth.users (id, email, raw_user_meta_data) values (:C, 'laura@correo.co', '{"nombre":"Laura Pérez"}');
select t.ok((select rol from obras.miembros where user_id = :C) = 'cliente', 'al registrarse, la invitación se convierte en acceso');
select t.ok((select nombre from obras.perfiles where id = :C) = 'Laura Pérez', 'el perfil toma el nombre del registro');
select t.ok(not exists (select 1 from obras.invitaciones where email = 'laura@correo.co'), 'la invitación aplicada se elimina');

select t.claims(:R); set role authenticated;
select t.err($$select obras.invitar((select id from t.v where k='p1'), 'z@z.co', 'cliente')$$, 'NO_AUTORIZADO');
select t.err($$select obras.accesos((select id from t.v where k='p1'))$$, 'NO_AUTORIZADO');

-- 3. Presupuesto ───────────────────────────────────────────────────
reset role; select t.claims(:A); set role authenticated;
insert into obras.items (proyecto_id, capitulo, descripcion, unidad, cantidad, vr_mano_obra, vr_material, orden)
select id, 'Pisos', 'Enchape de piso', 'm²', 60, 10000, 0, 1 from t.v where k = 'p1';
insert into obras.items (proyecto_id, capitulo, descripcion, unidad, cantidad, vr_mano_obra, vr_material, orden)
select id, 'Muros', 'Pintura a dos manos', 'm²', 100, 4000, 1500, 2 from t.v where k = 'p1';
insert into obras.items (proyecto_id, capitulo, descripcion, unidad, cantidad, vr_mano_obra, orden)
select id, 'Pisos', 'Piso del local', 'm²', 40, 12000, 1 from t.v where k = 'p2';
insert into t.v select 'piso', id from obras.items where descripcion = 'Enchape de piso';
insert into t.v select 'pintura', id from obras.items where descripcion = 'Pintura a dos manos';
insert into t.v select 'local', id from obras.items where descripcion = 'Piso del local';
select t.ok((select sum(vr_presupuestado) from obras.v_items where proyecto_id = (select id from t.v where k='p1')) = 1150000, 'presupuesto: 60×10.000 + 100×5.500 = 1.150.000');

-- 4. Residente ─────────────────────────────────────────────────────
reset role; select t.claims(:R); set role authenticated;
select t.ok((select count(*) from obras.proyectos) = 1, 'el residente solo ve su obra');
insert into obras.avances (item_id, cantidad, nota) values ((select id from t.v where k='piso'), 20, 'Sala');
insert into obras.avances (item_id, cantidad) values ((select id from t.v where k='pintura'), 50);
select t.ok((select proyecto_id from obras.avances where nota = 'Sala') = (select id from t.v where k='p1'), 'el avance toma el proyecto del ítem');
select t.err($$insert into obras.avances (item_id, cantidad) values ((select id from t.v where k='local'), 5)$$, 'row-level security');
select t.err($$insert into obras.avances (item_id, cantidad, registrado_por) values ((select id from t.v where k='piso'), 5, '10000000-0000-0000-0000-0000000000a1')$$, 'row-level security');
select t.err($$insert into obras.items (proyecto_id, descripcion, unidad, cantidad) values ((select id from t.v where k='p1'), 'Nuevo', 'm²', 1)$$, 'row-level security');
select t.ok((select count(*) from obras.pagos) = 0 and (select count(*) from obras.gastos) = 0 and (select count(*) from obras.cortes) = 0, 'el residente no ve pagos, costos ni cortes');
select t.ok((select pagado is null and costo is null and facturado is null from obras.v_proyectos), 'el residente no ve cifras de dinero en el resumen');
insert into obras.bitacora (proyecto_id, titulo, texto, visible_cliente) values ((select id from t.v where k='p1'), 'Inicio de enchape', 'Se inició la sala', true);
insert into obras.bitacora (proyecto_id, titulo, visible_cliente) values ((select id from t.v where k='p1'), 'Nota interna', false);
insert into obras.medios (proyecto_id, tipo, bucket, ruta, visible_cliente) values ((select id from t.v where k='p1'), 'foto', 'obras', (select id::text from t.v where k='p1') || '/sala.jpg', true);
insert into obras.medios (proyecto_id, tipo, bucket, ruta, visible_cliente) values ((select id from t.v where k='p1'), 'foto', 'obras', (select id::text from t.v where k='p1') || '/interna.jpg', false);
select t.err($$insert into obras.medios (proyecto_id, tipo, bucket, ruta, publico) values ((select id from t.v where k='p1'), 'foto', 'publico', (select id::text from t.v where k='p1') || '/x.jpg', true)$$, 'row-level security');
-- Storage
insert into storage.objects (bucket_id, name) values ('obras', (select id::text from t.v where k='p1') || '/sala.jpg');
insert into storage.objects (bucket_id, name) values ('obras', (select id::text from t.v where k='p1') || '/interna.jpg');
select t.err($$insert into storage.objects (bucket_id, name) values ('obras', (select id::text from t.v where k='p2') || '/x.jpg')$$, 'row-level security');
select t.err($$insert into storage.objects (bucket_id, name) values ('publico', (select id::text from t.v where k='p1') || '/x.jpg')$$, 'row-level security');
select t.err($$insert into storage.objects (bucket_id, name) values ('obras', 'sin-carpeta.jpg')$$, 'row-level security');

-- 5. Cliente ───────────────────────────────────────────────────────
reset role; select t.claims(:C); set role authenticated;
select t.ok((obras.mi_cuenta() -> 'obras' -> 0 ->> 'rol') = 'cliente', 'mi_cuenta devuelve la obra del cliente con su rol');
select t.ok((select count(*) from obras.proyectos) = 1 and (select count(*) from obras.items) = 2, 'el cliente ve su obra y su presupuesto');
select t.ok((select count(*) from obras.avances) = 2, 'el cliente ve los avances');
select t.ok((select count(*) from obras.bitacora) = 1, 'el cliente no ve notas internas de bitácora');
select t.ok((select count(*) from obras.medios) = 1, 'el cliente no ve archivos internos');
select t.ok((select count(*) from storage.objects) = 1, 'el cliente solo puede descargar archivos visibles para él');
select t.err($$insert into obras.avances (item_id, cantidad) values ((select id from t.v where k='piso'), 1)$$, 'row-level security');
select t.err($$insert into obras.bitacora (proyecto_id, titulo) values ((select id from t.v where k='p1'), 'Hola')$$, 'row-level security');
select t.ok((select count(*) from obras.miembros) = 1, 'el cliente solo ve su propio vínculo');
select t.ok((select costo is null and pagado = 0 from obras.v_proyectos), 'el cliente ve pagos pero no costos ni margen');
update obras.proyectos set nombre = 'Hackeado';
reset role; select t.ok((select nombre from obras.proyectos where id = (select id from t.v where k='p1')) = 'Apartamento Chicó', 'el cliente no puede editar la obra');

-- 6. Extraño ───────────────────────────────────────────────────────
select t.claims(:X); set role authenticated;
select t.ok((select count(*) from obras.proyectos) + (select count(*) from obras.items) + (select count(*) from obras.avances) + (select count(*) from storage.objects) = 0, 'una cuenta sin obras no ve nada');
select t.ok(jsonb_array_length(obras.mi_cuenta() -> 'obras') = 0, 'mi_cuenta de una cuenta sin obras viene vacía');
select t.err($$select obras.crear_corte((select id from t.v where k='p1'))$$, 'NO_AUTORIZADO');

-- 7. Cortes y pagos ────────────────────────────────────────────────
reset role; select t.claims(:A); set role authenticated;
select t.ok((select pct_ejecutado from obras.v_proyectos where id = (select id from t.v where k='p1')) = round(475000::numeric / 1150000 * 100, 1), 'avance ponderado por valor: 475.000 / 1.150.000');
select t.ok((select pct_tiempo from obras.v_proyectos where id = (select id from t.v where k='p1')) = 50, 'tiempo transcurrido: 10 de 20 días = 50 %');
insert into t.v select 'c1', obras.crear_corte((select id from t.v where k='p1'), null, 'Primer corte');
select t.ok((select numero = 1 and total = 475000 and n_avances = 2 from obras.v_cortes where id = (select id from t.v where k='c1')), 'corte 1 agrupa los 2 avances por 475.000');
select t.err($$select obras.crear_corte((select id from t.v where k='p1'))$$, 'SIN_AVANCES');

reset role; select t.claims(:R); set role authenticated;
update obras.avances set cantidad = 99 where nota = 'Sala';
reset role; select t.ok((select cantidad from obras.avances where nota = 'Sala') = 20, 'el residente ya no puede editar un avance que entró a un corte');

select t.claims(:A); set role authenticated;
select t.err($$insert into obras.pagos (proyecto_id, valor, corte_id) values ((select id from t.v where k='p1'), 100000, (select id from t.v where k='c1'))$$, 'CORTE_BORRADOR');
select obras.aprobar_corte((select id from t.v where k='c1'));
select t.err($$update obras.avances set cantidad = 25 where nota = 'Sala'$$, 'CORTE_CERRADO');
select t.err($$delete from obras.avances where nota = 'Sala'$$, 'CORTE_CERRADO');
select t.err($$update obras.items set vr_mano_obra = 11000 where id = (select id from t.v where k='piso')$$, 'ITEM_CON_CORTES');
update obras.items set cantidad = 65 where id = (select id from t.v where k='piso');
select t.ok((select cantidad from obras.items where id = (select id from t.v where k='piso')) = 65, 'la cantidad presupuestada sí se puede ajustar');
select t.err($$delete from obras.cortes where id = (select id from t.v where k='c1')$$, 'CORTE_CERRADO');

insert into obras.pagos (proyecto_id, valor, corte_id, concepto) values ((select id from t.v where k='p1'), 300000, (select id from t.v where k='c1'), 'Abono corte 1');
select t.ok((select estado from obras.cortes where id = (select id from t.v where k='c1')) = 'aprobado', 'con pago parcial el corte sigue aprobado');
insert into obras.pagos (proyecto_id, valor, corte_id, concepto) values ((select id from t.v where k='p1'), 175000, (select id from t.v where k='c1'), 'Saldo corte 1');
select t.ok((select estado from obras.cortes where id = (select id from t.v where k='c1')) = 'pagado', 'cuando los pagos cubren el total, el corte queda pagado');
select t.err($$select obras.reabrir_corte((select id from t.v where k='c1'))$$, 'CORTE_CON_PAGOS');
delete from obras.pagos where concepto = 'Saldo corte 1';
select t.ok((select estado from obras.cortes where id = (select id from t.v where k='c1')) = 'aprobado', 'si se borra un pago, el corte vuelve a aprobado');

insert into obras.gastos (proyecto_id, categoria, descripcion, valor) values ((select id from t.v where k='p1'), 'mano_obra', 'Nómina semana 1', 280000);
select t.ok((select facturado = 475000 and pagado = 300000 and costo = 280000 from obras.v_proyectos where id = (select id from t.v where k='p1')), 'resumen admin: facturado, pagado y costo real');

-- Excedido
insert into obras.avances (item_id, cantidad) values ((select id from t.v where k='pintura'), 60);
select t.ok((select items_excedidos from obras.v_proyectos where id = (select id from t.v where k='p1')) = 1, 'alerta: un ítem ejecutado por encima de lo presupuestado');
select t.err($$delete from obras.items where id = (select id from t.v where k='pintura')$$, 'ITEM_CON_CORTES');

-- 8. Cliente ve cortes y pagos ─────────────────────────────────────
reset role; select t.claims(:C); set role authenticated;
select t.ok((select count(*) from obras.v_cortes) = 1 and (select count(*) from obras.pagos) = 1, 'el cliente ve sus cortes y pagos');
select t.ok((select count(*) from obras.gastos) = 0, 'el cliente nunca ve los costos del contratista');
reset role; select t.claims(:C2); set role authenticated;
select t.ok((select count(*) from obras.v_cortes) = 0 and (select count(*) from obras.items) = 1, 'otro cliente no ve cortes ni ítems de obras ajenas');

-- 9. Portafolio público ───────────────────────────────────────────
reset role; select t.claims(null); set role anon;
select t.ok(jsonb_array_length(obras.portafolio()) = 0, 'sin proyectos publicados, el portafolio está vacío');
select t.err($$select * from obras.proyectos$$, 'permission denied');
insert into obras.solicitudes (nombre, telefono, ciudad, servicio) values ('Pedro', '3009998877', 'Ibagué', 'Remodelación');
select t.err($$select * from obras.solicitudes$$, 'permission denied');
select t.err($$insert into obras.solicitudes (nombre, telefono, ciudad, estado) values ('X', '3000000000', 'Bogotá', 'ganada')$$, 'row-level security');

reset role; select t.claims(:A); set role authenticated;
select t.err($$update obras.proyectos set publico = true where id = (select id from t.v where k='p1')$$, 'check constraint');
update obras.proyectos set publico = true, slug = 'apartamento-chico', resumen_publico = 'Remodelación completa', alcance = '{Pisos,Pintura}' where id = (select id from t.v where k='p1');
insert into obras.medios (proyecto_id, tipo, etiqueta, bucket, ruta, publico) values ((select id from t.v where k='p1'), 'foto', 'antes', 'publico', (select id::text from t.v where k='p1') || '/antes.jpg', true);
insert into obras.medios (proyecto_id, tipo, url_externa, publico) values ((select id from t.v where k='p1'), 'video', 'https://www.youtube.com/watch?v=abc', true);
select t.err($$insert into obras.medios (proyecto_id, tipo, bucket, ruta, publico) values ((select id from t.v where k='p1'), 'foto', 'publico', 'x/y.jpg', false)$$, 'check constraint');
insert into storage.objects (bucket_id, name) values ('publico', (select id::text from t.v where k='p1') || '/antes.jpg');
reset role; select t.claims(null); set role anon;
select t.ok(jsonb_array_length(obras.portafolio()) = 1, 'el proyecto publicado aparece en el portafolio');
select t.ok(jsonb_array_length(obras.portafolio() -> 0 -> 'medios') = 2, 'solo salen los archivos marcados como públicos');
select t.ok((obras.portafolio() -> 0 -> 'presupuesto') = 'null'::jsonb, 'las cifras no se publican si no se autoriza');
reset role; update obras.proyectos set publicar_cifras = true where slug = 'apartamento-chico';
set role anon;
select t.ok((obras.portafolio() -> 0 -> 'presupuesto') = 'null'::jsonb, 'las cifras solo se publican cuando la obra está terminada');
reset role; update obras.proyectos set estado = 'terminada' where slug = 'apartamento-chico';
set role anon;
select t.ok((obras.portafolio() -> 0 -> 'presupuesto' ->> 'presupuestado')::numeric = 1200000, 'con autorización se publican presupuestado y ejecutado');

-- 10. Ajustes privados ────────────────────────────────────────────
reset role; select t.claims(:A); set role authenticated;
update obras.ajustes set deploy_hook = 'https://api.vercel.com/v1/integrations/deploy/abc';
select t.ok(obras.deploy_hook() like 'https://api.vercel.com/%', 'el admin lee el deploy hook');
reset role; select t.claims(:C); set role authenticated;
select t.err($$select obras.deploy_hook()$$, 'NO_AUTORIZADO');
select t.ok((select count(*) from obras.ajustes) = 0, 'el cliente no ve los ajustes');

-- 11. Convivencia con ACEVAR GROUP ───────────────────────────────
reset role; select t.claims(:C); set role authenticated;
select t.ok(public.es_admin() = false, 'public.es_admin() sigue funcionando para usuarios de obras');
select t.claims(:A);
select t.ok(public.es_admin() = true, 'el mismo admin del Group es admin de obras');
reset role;
select t.ok((select count(*) from obras.solicitudes) = 2, 'las solicitudes anteriores se migraron y las nuevas llegan a obras.solicitudes');
\echo 'TODAS LAS PRUEBAS DE OBRAS PASARON'
