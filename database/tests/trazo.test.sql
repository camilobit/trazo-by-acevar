-- Pruebas de la plataforma multiempresa. Base: stub de Supabase + 01_base.sql +
-- usuarios de prueba y superadmin + 02_trazo.sql + 03_publico.sql (ver tests/correr.sh).
-- Cada comprobación imprime OK o detiene el script con FALLA.
\set ON_ERROR_STOP on
\set QUIET on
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
-- Simula la sesión: usuario y nivel de verificación (aal1 = solo contraseña, aal2 = con código).
create or replace function t.como(u uuid, aal text default 'aal2') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(u::text, ''), false);
  perform set_config('request.jwt.claims', case when u is null then json_build_object('role', 'anon')::text
    else json_build_object('sub', u, 'aal', aal, 'role', 'authenticated')::text end, false);
end $$;
create table t.v (k text primary key, id uuid, txt text);
grant usage on schema t to anon, authenticated;
grant execute on all functions in schema t to anon, authenticated;
grant all on t.v to anon, authenticated;
create or replace function t.id(k text) returns uuid language sql stable as $$ select id from t.v where t.v.k = $1 $$;
create or replace function t.txt(k text) returns text language sql stable as $$ select txt from t.v where t.v.k = $1 $$;
grant execute on function t.id(text), t.txt(text) to anon, authenticated;

\set S  '\'a0000000-0000-0000-0000-000000000001\''
\set AD '\'a0000000-0000-0000-0000-000000000002\''
\set DI '\'a0000000-0000-0000-0000-000000000003\''
\set RE '\'a0000000-0000-0000-0000-000000000004\''
\set CO '\'a0000000-0000-0000-0000-000000000005\''
\set P2 '\'b0000000-0000-0000-0000-000000000001\''
\set CL '\'c0000000-0000-0000-0000-000000000001\''
\set C2 '\'c0000000-0000-0000-0000-000000000002\''
\set X  '\'f0000000-0000-0000-0000-000000000001\''

insert into auth.users (id, email) values
 (:AD, 'admin@trazo.co'), (:DI, 'director@trazo.co'), (:RE, 'residente@trazo.co'), (:CO, 'conta@trazo.co'),
 (:P2, 'gerente@constructorab.com'), (:CL, 'laura@cliente.co'), (:C2, 'mike@clienteb.com'), (:X, 'extrano@x.co');
insert into auth.mfa_factors (user_id, status) values (:S, 'verified'), (:AD, 'verified');

-- 1. Arranque ─────────────────────────────────────────────────────
select t.ok((select count(*) from obras.empresas) = 1 and (select nombre from obras.empresas) = 'Trazo', 'existe la empresa 1: Trazo');
select t.ok((select empresa_sitio from obras.plataforma) = (select id from obras.empresas where nombre = 'Trazo'), 'Trazo es la empresa del sitio');
select t.ok((select rol from obras.miembros_empresa where user_id = :S) = 'propietario', 'el superadmin quedó como propietario de Trazo');
insert into t.v select 'trazo', id from obras.empresas where nombre = 'Trazo';

-- 2. Verificación en dos pasos ───────────────────────────────────────
select t.como(:S, 'aal1'); set role authenticated;
select t.ok((obras.mi_cuenta() ->> 'mfa_requerido')::boolean, 'mi_cuenta avisa que el propietario necesita el doble factor');
select t.ok((select count(*) from obras.empresas) = 0, 'sin doble factor, el propietario no ve su empresa');
select t.err($$insert into obras.proyectos (empresa_id, nombre, ciudad) values (t.id('trazo'), 'X', 'Bogotá')$$, 'row-level security');
select t.err($$select obras.empresas_plataforma()$$, 'MFA_REQUERIDO');
reset role; select t.como(:S); set role authenticated;
select t.ok((select count(*) from obras.empresas) = 1, 'con doble factor, sí la ve');

-- 3. El superadmin crea otra empresa e invita a su propietario ──────────
insert into t.v (k, id, txt) select 'empB', (r ->> 'empresa_id')::uuid, r ->> 'token'
  from (select obras.crear_empresa('Constructora B', 'US', 'USD', 'en', 'Gerente@ConstructoraB.com') r) x;
select t.ok(length(t.txt('empB')) = 64, 'crear_empresa devuelve un enlace de 64 caracteres para el propietario');
reset role;
select t.ok((select token_hash from obras.invitaciones where empresa_id = t.id('empB')) = obras.hash_token(t.txt('empB')), 'la base guarda solo la huella del enlace');
select t.como(:X); set role authenticated;
select t.err($$select obras.crear_empresa('Pirata', 'CO', 'COP', 'es', 'x@x.co')$$, 'NO_AUTORIZADO');
select t.err(format('select obras.aceptar_invitacion(%L)', t.txt('empB')), 'CORREO_DISTINTO');
reset role; select t.como(:P2, 'aal1'); set role authenticated;
select obras.aceptar_invitacion(t.txt('empB'));
select t.err(format('select obras.aceptar_invitacion(%L)', t.txt('empB')), 'INVITACION_INVALIDA');
reset role;
select t.ok((select rol from obras.miembros_empresa where user_id = :P2 and empresa_id = t.id('empB')) = 'propietario', 'el gerente de B es propietario de B');

-- 4. Equipo de Trazo ───────────────────────────────────────────────
select t.como(:S); set role authenticated;
insert into t.v (k, txt) select 'invAD', obras.invitar_equipo(t.id('trazo'), 'admin@trazo.co', 'administrador') ->> 'token';
insert into t.v (k, txt) select 'invDI', obras.invitar_equipo(t.id('trazo'), 'director@trazo.co', 'director') ->> 'token';
insert into t.v (k, txt) select 'invRE', obras.invitar_equipo(t.id('trazo'), 'residente@trazo.co', 'residente') ->> 'token';
insert into t.v (k, txt) select 'invCO', obras.invitar_equipo(t.id('trazo'), 'conta@trazo.co', 'contabilidad') ->> 'token';
reset role; select t.como(:AD); set role authenticated; select obras.aceptar_invitacion(t.txt('invAD'));
reset role; select t.como(:DI); set role authenticated; select obras.aceptar_invitacion(t.txt('invDI'));
reset role; select t.como(:RE); set role authenticated; select obras.aceptar_invitacion(t.txt('invRE'));
reset role; select t.como(:CO); set role authenticated; select obras.aceptar_invitacion(t.txt('invCO'));
reset role;
select t.ok((select count(*) from obras.miembros_empresa where empresa_id = t.id('trazo')) = 5, 'Trazo tiene 5 personas en el equipo');
select t.como(:AD); set role authenticated;
select t.err($$select obras.invitar_equipo(t.id('trazo'), 'nuevo@x.co', 'propietario')$$, 'solo un propietario invita');
select t.err(format('select obras.cambiar_rol(t.id(%L), %L, %L)', 'trazo', :S, 'director'), 'solo un propietario');
select t.ok(jsonb_array_length(obras.equipo(t.id('trazo')) -> 'miembros') = 5, 'el administrador ve el equipo');
select t.ok((select (m ->> 'mfa')::boolean from jsonb_array_elements(obras.equipo(t.id('trazo')) -> 'miembros') m where m ->> 'email' = 'conta@trazo.co') = false,
            'el equipo muestra quién no ha activado el doble factor');
reset role; select t.como(:DI); set role authenticated;
select t.err($$select obras.equipo(t.id('trazo'))$$, 'NO_AUTORIZADO');
select t.err($$select obras.invitar_equipo(t.id('trazo'), 'z@z.co', 'residente')$$, 'NO_AUTORIZADO');
reset role; select t.como(:S); set role authenticated;
select t.err(format('select obras.cambiar_rol(t.id(%L), %L, %L)', 'trazo', :S, 'administrador'), 'ULTIMO_PROPIETARIO');
select t.err(format('select obras.quitar_miembro(t.id(%L), %L)', 'trazo', :S), 'ULTIMO_PROPIETARIO');

-- 5. Obras, monedas y códigos ───────────────────────────────────────
reset role; select t.como(:AD); set role authenticated;
insert into obras.proyectos (empresa_id, nombre, ciudad, fecha_inicio, fecha_fin_prevista)
values (t.id('trazo'), 'Apartamento Chicó', 'Bogotá', public.hoy() - 10, public.hoy() + 10);
insert into obras.proyectos (empresa_id, nombre, ciudad, moneda, idioma) values (t.id('trazo'), 'Casa Miami', 'Miami', 'USD', 'en');
reset role;
insert into t.v select 'p1', id from obras.proyectos where nombre = 'Apartamento Chicó';
insert into t.v select 'pUSD', id from obras.proyectos where nombre = 'Casa Miami';
select t.ok((select codigo from obras.proyectos where id = t.id('p1')) = 'TRZ-' || to_char(public.hoy(), 'YYYY') || '-001', 'la obra recibe el código de su empresa: TRZ-año-001');
select t.ok((select moneda || idioma from obras.proyectos where id = t.id('p1')) = 'COPes', 'por defecto, la obra toma la moneda y el idioma de la empresa');
select t.ok((select moneda || idioma from obras.proyectos where id = t.id('pUSD')) = 'USDen', 'una obra puede ir en dólares y en inglés');
select t.como(:DI); set role authenticated;
select t.err($$insert into obras.proyectos (empresa_id, nombre, ciudad) values (t.id('trazo'), 'Obra del director', 'Bogotá')$$, 'row-level security');
select t.ok((select count(*) from obras.v_proyectos) = 0, 'el director no ve obras que no le asignaron');
reset role; select t.como(:P2); set role authenticated;
insert into obras.proyectos (empresa_id, nombre, ciudad) values (t.id('empB'), 'House Orlando', 'Orlando');
select t.err($$insert into obras.proyectos (empresa_id, nombre, ciudad) values (t.id('trazo'), 'Intrusa', 'Bogotá')$$, 'row-level security');
reset role;
insert into t.v select 'pB', id from obras.proyectos where nombre = 'House Orlando';
select t.ok((select codigo like 'OBR-%' and moneda = 'USD' from obras.proyectos where id = t.id('pB')), 'la obra de B usa el prefijo y la moneda de B');

-- 6. Presupuesto, asignaciones y residente sin precios ────────────────
select t.como(:AD); set role authenticated;
insert into obras.items (proyecto_id, capitulo, descripcion, unidad, cantidad, vr_mano_obra, vr_material, orden)
values (t.id('p1'), 'Pisos', 'Enchape de piso', 'm²', 60, 10000, 0, 1), (t.id('p1'), 'Muros', 'Pintura a dos manos', 'm²', 100, 4000, 1500, 2);
insert into obras.items (proyecto_id, descripcion, unidad, cantidad, vr_mano_obra) values (t.id('pUSD'), 'Drywall', 'sqft', 500, 2.75);
select obras.asignar_obra(t.id('p1'), :DI, true);
select obras.asignar_obra(t.id('p1'), :RE, true);
select t.err(format('select obras.asignar_obra(t.id(%L), %L, true)', 'p1', :CO), 'EQUIPO_INVALIDO');
select t.err(format('select obras.asignar_obra(t.id(%L), %L, true)', 'p1', :P2), 'EQUIPO_INVALIDO');
reset role;
insert into t.v select 'piso', id from obras.items where descripcion = 'Enchape de piso';
insert into t.v select 'pintura', id from obras.items where descripcion = 'Pintura a dos manos';
select t.ok((select vr_unitario from obras.items i, lateral (select i.vr_mano_obra + i.vr_material vr_unitario) x where descripcion = 'Drywall') = 2.75, 'los valores en dólares guardan centavos');

select t.como(:RE); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos) = 1, 'el residente ve solo la obra asignada');
select t.ok((select count(*) from obras.v_items where vr_unitario is not null or vr_mano_obra is not null or vr_presupuestado is not null) = 0, 'el residente no recibe ningún precio en v_items');
select t.ok((select count(*) from obras.v_items) = 2, 'el residente sí ve las cantidades');
select t.ok((select presupuestado is null and ejecutado is null and facturado is null and pagado is null and costo is null from obras.v_proyectos), 'en v_proyectos el residente no ve dinero');
select t.err($$select vr_mano_obra from obras.items$$, 'permission denied');
select t.err($$select * from obras.items$$, 'permission denied');
select t.ok((select count(*) from obras.items) = 2, 'el residente lee las columnas sin dinero de la tabla');
insert into obras.avances (item_id, cantidad, nota) values (t.id('piso'), 20, 'Sala');
insert into obras.avances (item_id, cantidad) values (t.id('pintura'), 50);
select t.err($$insert into obras.items (proyecto_id, descripcion, unidad, cantidad) values (t.id('p1'), 'Item pirata', 'm', 1)$$, 'row-level security');
select t.ok(jsonb_array_length(obras.indicadores(t.id('p1')) -> 'curva') = 1, 'el residente ve la curva de avance (en porcentaje)');
select t.ok(((obras.indicadores(t.id('p1')) -> 'capitulos' -> 0 ->> 'pct')::numeric) = 33.3, 'avance del capítulo Pisos: 20 de 60 = 33,3 %');
select t.ok((select pct_ejecutado from obras.v_proyectos) = 41.3, 'avance de la obra ponderado por valor: 475.000 / 1.150.000 = 41,3 %');
select t.ok(((obras.mi_cuenta() ->> 'mfa_requerido')::boolean) = false, 'al residente no se le exige el doble factor');
reset role; select t.como(:RE, 'aal1'); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos) = 1, 'el residente trabaja sin doble factor');

-- 7. Director: cortes y costos ──────────────────────────────────────
reset role; select t.como(:DI); set role authenticated;
select t.ok((select presupuestado from obras.v_proyectos) = 1150000, 'el director ve el presupuesto de su obra');
insert into t.v (k, id) select 'c1', obras.crear_corte(t.id('p1'));
select obras.aprobar_corte(t.id('c1'));
select t.ok((select total from obras.v_cortes where id = t.id('c1')) = 475000, 'corte 1: 20×10.000 + 50×5.500 = 475.000');
insert into obras.gastos (proyecto_id, categoria, descripcion, valor) values (t.id('p1'), 'mano_obra', 'Nómina semana 1', 180000);
select t.err($$insert into obras.pagos (proyecto_id, valor) values (t.id('p1'), 1000)$$, 'row-level security');
select t.ok((select costo from obras.v_proyectos) = 180000, 'el director ve los costos de su obra');
reset role; select t.como(:RE); set role authenticated;
select t.ok((select count(*) from obras.cortes) + (select count(*) from obras.v_cortes) + (select count(*) from obras.gastos) + (select count(*) from obras.pagos) = 0, 'el residente no ve cortes, pagos ni costos');
select t.err($$select obras.crear_corte(t.id('p1'))$$, 'NO_AUTORIZADO');

-- 8. Contabilidad y pagos inmutables ─────────────────────────────────
reset role; select t.como(:CO, 'aal1'); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos) = 0, 'contabilidad sin doble factor no ve nada');
reset role; select t.como(:CO); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos) = 2, 'contabilidad ve todas las obras de Trazo');
insert into obras.pagos (proyecto_id, valor, concepto, corte_id) values (t.id('p1'), 475000, 'Pago corte 1', t.id('c1'));
select t.ok((select estado from obras.cortes where id = t.id('c1')) = 'pagado', 'el corte pasa a pagado');
select t.err($$insert into obras.items (proyecto_id, descripcion, unidad, cantidad) values (t.id('p1'), 'No', 'm', 1)$$, 'row-level security');
select t.err($$select obras.crear_corte(t.id('p1'))$$, 'NO_AUTORIZADO');
select t.err($$update obras.pagos set valor = 1 where proyecto_id = t.id('p1')$$, 'permission denied');
select t.err($$delete from obras.pagos where proyecto_id = t.id('p1')$$, 'permission denied');
reset role;
select t.err($$update obras.pagos set valor = 1$$, 'INMUTABLE');
select t.err($$delete from obras.pagos$$, 'INMUTABLE');
select t.err($$update obras.gastos set valor = 1$$, 'INMUTABLE');
select t.como(:CO); set role authenticated;
select t.err($$select obras.anular_pago((select id from obras.pagos limit 1), 'no')$$, 'MOTIVO_REQUERIDO');
select obras.anular_pago((select id from obras.pagos limit 1), 'Consignación devuelta por el banco');
select t.ok((select estado from obras.cortes where id = t.id('c1')) = 'aprobado', 'al anular el pago, el corte vuelve a aprobado');
select t.ok((select pagado from obras.v_proyectos where id = t.id('p1')) = 0, 'los pagos anulados no suman');
select t.err($$select obras.anular_pago((select id from obras.pagos limit 1), 'Otra vez anulado')$$, 'INMUTABLE');
select t.ok((select count(*) from obras.pagos where anulado) = 1, 'el pago anulado se conserva en el historial');
insert into obras.pagos (proyecto_id, valor, concepto, corte_id) values (t.id('p1'), 475000, 'Pago corte 1 (bien)', t.id('c1'));
select obras.anular_gasto((select id from obras.gastos limit 1), 'Se registró en la obra equivocada');
select t.ok((select costo from obras.v_proyectos where id = t.id('p1')) = 0, 'los costos anulados no suman');
reset role; select t.como(:DI); set role authenticated;
select t.err($$select obras.anular_gasto((select id from obras.gastos limit 1), 'Prueba de director')$$, 'NO_AUTORIZADO');
select t.err($$select obras.reabrir_corte(t.id('c1'))$$, 'CORTE_CON_PAGOS');

-- 9. Clientes ───────────────────────────────────────────────────────
reset role; select t.como(:AD); set role authenticated;
insert into obras.clientes (empresa_id, nombre, email, telefono) values (t.id('trazo'), 'Laura Pérez', 'laura@cliente.co', '3001234567');
update obras.proyectos set cliente_id = (select id from obras.clientes where email = 'laura@cliente.co') where id = t.id('p1');
reset role; select t.como(:P2); set role authenticated;
insert into obras.clientes (empresa_id, nombre, email) values (t.id('empB'), 'Mike Smith', 'mike@clienteb.com');
update obras.proyectos set cliente_id = (select id from obras.clientes where email = 'mike@clienteb.com') where id = t.id('pB');
reset role;
select t.err(format($$update obras.proyectos set cliente_id = (select id from obras.clientes where email = 'laura@cliente.co') where id = %L$$, t.id('pB')), 'CLIENTE_INVALIDO');
select t.como(:DI); set role authenticated;
insert into t.v (k, txt) select 'invCL', obras.invitar_cliente(t.id('p1'), 'laura@cliente.co') ->> 'token';
reset role; select t.como(:RE); set role authenticated;
select t.err($$select obras.invitar_cliente(t.id('p1'), 'otro@x.co')$$, 'NO_AUTORIZADO');
select t.err($$select obras.clientes_empresa(t.id('trazo'))$$, 'NO_AUTORIZADO');
select t.ok((select count(*) from obras.clientes) = 0, 'el residente no ve los datos de los clientes');
reset role; select t.como(:CL, 'aal1'); set role authenticated;
select obras.aceptar_invitacion(t.txt('invCL'));
select t.ok(jsonb_array_length(obras.mi_cuenta() -> 'obras_cliente') = 1, 'el cliente ve su obra en su cuenta');
select t.ok(((obras.mi_cuenta() ->> 'mfa_requerido')::boolean) = false, 'al cliente no se le exige el doble factor');
select t.ok((select count(*) from obras.v_proyectos) = 1 and (select mi_rol from obras.v_proyectos) = 'cliente', 'el cliente ve solo su obra, como cliente');
select t.ok((select sum(vr_presupuestado) from obras.v_items) = 1150000, 'el cliente ve su presupuesto');
select t.ok((select count(*) from obras.pagos) = 2, 'el cliente ve sus pagos (incluido el anulado, marcado)');
select t.ok((select costo from obras.v_proyectos) is null and (select count(*) from obras.gastos) = 0, 'el cliente no ve costos');
select t.err($$insert into obras.avances (item_id, cantidad) values (t.id('piso'), 1)$$, 'row-level security');
select t.err($$select obras.accesos(t.id('p1'))$$, 'NO_AUTORIZADO');
reset role;
select t.ok((select user_id from obras.clientes where email = 'laura@cliente.co') = :CL, 'la ficha del cliente queda ligada a su cuenta');

-- 10. Bitácora y archivos ───────────────────────────────────────────
select t.como(:RE); set role authenticated;
insert into obras.bitacora (proyecto_id, titulo, visible_cliente) values (t.id('p1'), 'Llegó el porcelanato', true), (t.id('p1'), 'Problema con el maestro', false);
insert into obras.medios (proyecto_id, tipo, bucket, ruta, visible_cliente) values (t.id('p1'), 'foto', 'obras', t.id('p1') || '/foto1.jpg', true), (t.id('p1'), 'foto', 'obras', t.id('p1') || '/interna.jpg', false);
select t.err($$insert into obras.medios (proyecto_id, tipo, bucket, ruta, publico) values (t.id('p1'), 'foto', 'publico', t.id('p1') || '/web.jpg', true)$$, 'row-level security');
insert into storage.objects (bucket_id, name) values ('obras', t.id('p1') || '/foto1.jpg');
select t.err($$insert into storage.objects (bucket_id, name) values ('obras', t.id('p1') || '/soportes/factura.pdf')$$, 'row-level security');
reset role; select t.como(:DI); set role authenticated;
insert into storage.objects (bucket_id, name) values ('obras', t.id('p1') || '/soportes/factura.pdf'), ('obras', t.id('p1') || '/interna.jpg');
reset role; select t.como(:RE); set role authenticated;
select t.ok((select count(*) from storage.objects where name like '%/soportes/%') = 0, 'el residente no ve los soportes de costos');
delete from storage.objects where name like '%interna.jpg';
reset role;
select t.ok((select count(*) from storage.objects where name like '%interna.jpg') = 1, 'el residente no borra archivos que subió otro');
select t.como(:CL); set role authenticated;
select t.ok((select count(*) from obras.bitacora) = 1, 'el cliente solo ve la bitácora visible para él');
select t.ok((select count(*) from obras.medios) = 1, 'el cliente solo ve las fotos visibles para él');
select t.ok((select count(*) from storage.objects) = 1, 'el cliente solo descarga los archivos visibles para él');

-- 11. Aislamiento total entre empresas ───────────────────────────────
reset role;
select t.como(:P2); set role authenticated;
insert into obras.items (proyecto_id, descripcion, unidad, cantidad, vr_mano_obra) values (t.id('pB'), 'Framing', 'sqft', 100, 9.5);
select t.ok((select count(*) from obras.v_proyectos) = 1 and (select empresa_id from obras.v_proyectos) = t.id('empB'), 'B solo ve su obra');
select t.ok((select count(*) from obras.proyectos where empresa_id = t.id('trazo')) = 0, 'B no ve obras de Trazo');
select t.ok((select count(*) from obras.v_items where proyecto_id = t.id('p1')) = 0, 'B no ve ítems de Trazo');
select t.ok((select count(*) from obras.avances) + (select count(*) from obras.pagos) + (select count(*) from obras.gastos)
           + (select count(*) from obras.bitacora) + (select count(*) from obras.medios) + (select count(*) from obras.v_cortes) = 0, 'B no ve avances, pagos, costos, bitácora, archivos ni cortes de Trazo');
select t.ok((select count(*) from obras.clientes) = 1, 'B solo ve sus clientes');
select t.ok((select count(*) from obras.miembros_empresa) = 1, 'B solo ve su equipo');
select t.ok((select count(*) from obras.empresas) = 1, 'B solo ve su empresa');
select t.ok((select count(*) from storage.objects) = 0, 'B no ve archivos de Trazo');
select t.err($$select obras.equipo(t.id('trazo'))$$, 'NO_AUTORIZADO');
select t.err($$select obras.indicadores(t.id('p1'))$$, 'NO_AUTORIZADO');
select t.err($$select obras.accesos(t.id('p1'))$$, 'NO_AUTORIZADO');
select t.err($$select obras.crear_corte(t.id('p1'))$$, 'NO_AUTORIZADO');
select t.err($$select obras.auditoria_empresa(t.id('trazo'))$$, 'NO_AUTORIZADO');
select t.err($$insert into obras.avances (item_id, cantidad) values (t.id('piso'), 1)$$, 'row-level security');
select t.err($$insert into obras.pagos (proyecto_id, valor) values (t.id('p1'), 1)$$, 'row-level security');
select t.err($$insert into storage.objects (bucket_id, name) values ('obras', t.id('p1') || '/x.jpg')$$, 'row-level security');
update obras.proyectos set nombre = 'Hackeada' where id = t.id('p1');
reset role;
select t.ok((select nombre from obras.proyectos where id = t.id('p1')) = 'Apartamento Chicó', 'B no puede modificar obras de Trazo');
select t.como(:CO); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos where empresa_id = t.id('empB')) = 0, 'Trazo no ve obras de B');

-- 12. El superadmin no ve datos de otras empresas, salvo soporte ─────────
reset role; select t.como(:S); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos where empresa_id = t.id('empB')) = 0, 'el superadmin no ve obras de B');
select t.ok((select (e ->> 'obras')::int from jsonb_array_elements(obras.empresas_plataforma()) e where e ->> 'nombre' = 'Constructora B') = 1,
            'el superadmin ve cuántas obras tiene B, sin verlas');
select t.err($$select obras.equipo(t.id('empB'))$$, 'NO_AUTORIZADO');
reset role; select t.como(:P2); set role authenticated;
select obras.dar_soporte(t.id('empB'), 2);
reset role; select t.como(:S); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos where empresa_id = t.id('empB')) = 1, 'con soporte activo, el superadmin ve la obra de B');
select t.ok((select mi_rol from obras.v_proyectos where empresa_id = t.id('empB')) = 'soporte', 'entra con el rol soporte');
select t.err($$insert into obras.items (proyecto_id, descripcion, unidad, cantidad) values (t.id('pB'), 'No', 'm', 1)$$, 'row-level security');
select t.err($$select obras.crear_corte(t.id('pB'))$$, 'NO_AUTORIZADO');
reset role; select t.como(:S, 'aal1'); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos where empresa_id = t.id('empB')) = 0, 'el soporte también exige el doble factor');
reset role; select t.como(:P2); set role authenticated;
select obras.quitar_soporte(t.id('empB'));
reset role; select t.como(:S); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos where empresa_id = t.id('empB')) = 0, 'al retirar el soporte, deja de verla');

-- 13. Suspender una empresa ─────────────────────────────────────────
select obras.cambiar_estado_empresa(t.id('empB'), 'suspendida');
select t.err($$select obras.cambiar_estado_empresa(t.id('trazo'), 'suspendida')$$, 'EMPRESA_SITIO');
reset role; select t.como(:P2); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos) = 0, 'con la empresa suspendida, su propietario no ve obras');
reset role; select t.como(:S); set role authenticated;
select obras.cambiar_estado_empresa(t.id('empB'), 'activa');

-- 14. Sitio público ─────────────────────────────────────────────────
reset role; select t.como(:DI); set role authenticated;
select t.err($$update obras.proyectos set publico = true, slug = 'chico', resumen_publico = 'Remodelación completa del apartamento.' where id = t.id('p1')$$, 'NO_AUTORIZADO');
reset role; select t.como(:P2); set role authenticated;
select t.err($$update obras.proyectos set publico = true, slug = 'orlando', resumen_publico = 'House framing in Orlando area.' where id = t.id('pB')$$, 'NO_AUTORIZADO');
select t.err($$select obras.deploy_hook()$$, 'NO_AUTORIZADO');
reset role; select t.como(:AD); set role authenticated;
update obras.proyectos set publico = true, slug = 'chico', resumen_publico = 'Remodelación completa del apartamento.' where id = t.id('p1');
reset role; select t.como(null); set role anon;
select t.ok(jsonb_array_length(obras.portafolio()) = 1, 'el portafolio público muestra la obra publicada de Trazo');
select t.ok((obras.cifras() ->> 'obras_en_ejecucion')::int = 0 and jsonb_array_length(obras.cifras() -> 'ciudades') = 0, 'las cifras públicas solo cuentan obras de Trazo en ejecución o terminadas');
select t.err($$select * from obras.proyectos$$, 'permission denied');
select t.err($$select * from obras.v_proyectos$$, 'permission denied');

-- 15. Solicitudes del sitio ─────────────────────────────────────────
insert into obras.solicitudes (nombre, telefono, ciudad) values ('Ana', '3001112233', 'Bogotá');
insert into obras.solicitudes (nombre, telefono, ciudad) values ('Ana', '3001112233', 'Bogotá');
insert into obras.solicitudes (nombre, telefono, ciudad) values ('Ana', '3001112233', 'Bogotá');
select t.err($$insert into obras.solicitudes (nombre, telefono, ciudad) values ('Ana', '3001112233', 'Bogotá')$$, 'DEMASIADOS_INTENTOS');
select t.err($$insert into obras.solicitudes (nombre, telefono, ciudad, empresa_id) values ('Eve', '3009998877', 'Bogotá', t.id('empB'))$$, 'permission denied');
reset role;
select t.ok((select count(*) from obras.solicitudes where empresa_id = t.id('trazo')) = 3, 'las solicitudes del sitio llegan a Trazo');
select t.como(:P2); set role authenticated;
select t.ok((select count(*) from obras.solicitudes) = 0, 'B no ve las solicitudes de Trazo');
reset role; select t.como(:AD); set role authenticated;
select t.ok((select count(*) from obras.solicitudes) = 3, 'el administrador de Trazo ve las solicitudes');

-- 16. Moneda fija y borrado de obras con movimientos ─────────────────
select t.err($$update obras.proyectos set moneda = 'USD' where id = t.id('p1')$$, 'MONEDA_FIJA');
select t.err($$delete from obras.proyectos where id = t.id('p1')$$, 'OBRA_CON_MOVIMIENTOS');

-- 17. Quitar a alguien del equipo le quita sus obras ───────────────────
reset role; select t.como(:S); set role authenticated;
select obras.quitar_miembro(t.id('trazo'), :RE);
reset role; select t.como(:RE); set role authenticated;
select t.ok((select count(*) from obras.v_proyectos) = 0, 'quien sale del equipo pierde el acceso a las obras');

-- 18. Auditoría ─────────────────────────────────────────────────────
reset role; select t.como(:S); set role authenticated;
select t.ok((select count(*) from jsonb_array_elements(obras.auditoria_empresa(t.id('trazo'))) a where a ->> 'accion' in ('pago_anulado', 'costo_anulado', 'miembro_quitado', 'corte_aprobado')) = 4,
            'la auditoría registra anulaciones, salidas del equipo y aprobaciones de cortes');
reset role; select t.como(:CO); set role authenticated;
select t.err($$select obras.auditoria_empresa(t.id('trazo'))$$, 'NO_AUTORIZADO');
reset role;
select t.ok((select count(*) from obras.auditoria where empresa_id = t.id('empB') and accion like 'soporte_%') = 2, 'el acceso de soporte queda en la auditoría de B');

\echo 'TODAS LAS PRUEBAS PASARON'
