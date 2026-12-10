-- =====================================================================
-- Ingeniería ACEVAR — control e interventoría de obra (esquema `obras`)
--
-- Vive en la MISMA base de datos que ACEVAR GROUP, en un esquema propio
-- para no chocar con las tablas del programa de aliados (public).
-- Reutiliza de ACEVAR GROUP:  public.admins, public.es_admin(), public.hoy().
--
-- Ejecutar DESPUÉS de los SQL de ACEVAR GROUP (001, 002, 003).
-- Luego: Supabase > Settings > API > Exposed schemas > agregar `obras`.
--
-- Roles:
--   admin      (tabla public.admins): todo, incluidos costos y márgenes.
--   residente  (obras.miembros): registra avances, bitácora y archivos de
--              sus obras. No ve pagos, cortes, costos ni márgenes.
--   cliente    (obras.miembros): ve el avance, presupuesto, cortes, pagos,
--              bitácora y archivos marcados como visibles para él.
-- =====================================================================

-- Verificación: este archivo necesita los SQL de ACEVAR GROUP ya ejecutados en esta base.
do $$
begin
  if to_regprocedure('public.hoy()') is null
     or to_regprocedure('public.es_admin()') is null
     or to_regclass('public.admins') is null then
    raise exception 'FALTAN_SQL_DEL_GROUP: ejecuta primero en esta base 001_alianzas.sql, 002_niveles.sql y 003_cierre_mensual.sql de ACEVAR GROUP (en ese orden) y luego este archivo.';
  end if;
  if to_regnamespace('obras') is not null then
    raise exception 'OBRAS_YA_EXISTE: el esquema obras ya existe (quizá de un intento anterior a medias). Si aún no tiene datos reales, ejecuta: drop schema obras cascade;  y vuelve a correr este archivo.';
  end if;
end $$;

create schema if not exists obras;
grant usage on schema obras to anon, authenticated, service_role;
create extension if not exists pgcrypto;

-- ───────────────────────── Tablas ─────────────────────────

create table obras.perfiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  email     text not null,
  nombre    text check (char_length(nombre) <= 120),
  telefono  text check (char_length(telefono) <= 20),
  creado    timestamptz not null default now()
);

create sequence obras.proyectos_consecutivo;

create table obras.proyectos (
  id                  uuid primary key default gen_random_uuid(),
  codigo              text unique,
  nombre              text not null check (char_length(nombre) between 2 and 160),
  cliente_nombre      text check (char_length(cliente_nombre) <= 160),
  ciudad              text not null check (char_length(ciudad) <= 60),
  direccion           text check (char_length(direccion) <= 200),
  tipo                text not null default 'Remodelación' check (char_length(tipo) <= 60),
  modalidad           text not null default 'mano_obra' check (modalidad in ('mano_obra', 'obra_completa')),
  estado              text not null default 'cotizacion' check (estado in ('cotizacion', 'ejecucion', 'suspendida', 'terminada')),
  fecha_inicio        date,
  fecha_fin_prevista  date,
  fecha_fin_real      date,
  area                numeric(10, 2) check (area >= 0),
  descripcion         text check (char_length(descripcion) <= 4000),
  -- Portafolio del sitio público
  publico             boolean not null default false,
  slug                text unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  resumen_publico     text check (char_length(resumen_publico) <= 600),
  alcance             text[] not null default '{}',
  destacado           boolean not null default false,
  duracion_txt        text check (char_length(duracion_txt) <= 60),
  publicar_cifras     boolean not null default false,
  testimonio          text check (char_length(testimonio) <= 800),
  testimonio_autor    text check (char_length(testimonio_autor) <= 120),
  camara              jsonb,
  creado              timestamptz not null default now(),
  actualizado         timestamptz not null default now(),
  check (fecha_fin_prevista is null or fecha_inicio is null or fecha_fin_prevista >= fecha_inicio),
  check (not publico or (slug is not null and resumen_publico is not null))
);

create table obras.miembros (
  proyecto_id uuid not null references obras.proyectos(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  rol         text not null check (rol in ('cliente', 'residente')),
  creado      timestamptz not null default now(),
  primary key (proyecto_id, user_id)
);
create index on obras.miembros (user_id);

create table obras.invitaciones (
  id          uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references obras.proyectos(id) on delete cascade,
  email       text not null check (email = lower(email) and email like '%_@_%'),
  rol         text not null check (rol in ('cliente', 'residente')),
  creado      timestamptz not null default now(),
  unique (proyecto_id, email)
);

-- Presupuesto: un ítem por actividad. Valor unitario = mano de obra + material.
create table obras.items (
  id            uuid primary key default gen_random_uuid(),
  proyecto_id   uuid not null references obras.proyectos(id) on delete cascade,
  capitulo      text not null default 'General' check (char_length(capitulo) <= 80),
  codigo        text check (char_length(codigo) <= 20),
  descripcion   text not null check (char_length(descripcion) between 2 and 300),
  unidad        text not null check (char_length(unidad) between 1 and 12),
  cantidad      numeric(14, 2) not null check (cantidad >= 0),
  vr_mano_obra  numeric(14, 0) not null default 0 check (vr_mano_obra >= 0),
  vr_material   numeric(14, 0) not null default 0 check (vr_material >= 0),
  orden         int not null default 0,
  creado        timestamptz not null default now()
);
create index on obras.items (proyecto_id, orden);

-- Actas de corte: agrupan avances medidos para cobrar.
create table obras.cortes (
  id             uuid primary key default gen_random_uuid(),
  proyecto_id    uuid not null references obras.proyectos(id) on delete cascade,
  numero         int not null,
  fecha          date not null default public.hoy(),
  estado         text not null default 'borrador' check (estado in ('borrador', 'aprobado', 'pagado')),
  observaciones  text check (char_length(observaciones) <= 2000),
  aprobado_en    timestamptz,
  creado         timestamptz not null default now(),
  unique (proyecto_id, numero)
);

-- Mediciones de obra ejecutada. Cantidad negativa = corrección.
create table obras.avances (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid not null references obras.proyectos(id) on delete cascade,
  item_id         uuid not null references obras.items(id) on delete restrict,
  fecha           date not null default public.hoy(),
  cantidad        numeric(14, 2) not null check (cantidad <> 0),
  nota            text check (char_length(nota) <= 500),
  corte_id        uuid references obras.cortes(id) on delete set null,
  registrado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  creado          timestamptz not null default now()
);
create index on obras.avances (proyecto_id, fecha);
create index on obras.avances (item_id);
create index on obras.avances (corte_id);

-- Pagos recibidos del cliente.
create table obras.pagos (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid not null references obras.proyectos(id) on delete cascade,
  fecha           date not null default public.hoy(),
  valor           numeric(14, 0) not null check (valor > 0),
  concepto        text not null default 'Abono' check (char_length(concepto) <= 160),
  medio           text check (char_length(medio) <= 40),
  referencia      text check (char_length(referencia) <= 80),
  corte_id        uuid references obras.cortes(id) on delete set null,
  registrado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  creado          timestamptz not null default now()
);
create index on obras.pagos (proyecto_id);

-- Costos reales del contratista (nómina, materiales, transporte...). Solo admin.
create table obras.gastos (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid not null references obras.proyectos(id) on delete cascade,
  fecha           date not null default public.hoy(),
  categoria       text not null check (categoria in ('mano_obra', 'materiales', 'equipos', 'transporte', 'administrativo', 'otros')),
  descripcion     text not null check (char_length(descripcion) between 2 and 200),
  proveedor       text check (char_length(proveedor) <= 120),
  valor           numeric(14, 0) not null check (valor > 0),
  item_id         uuid references obras.items(id) on delete set null,
  soporte         text check (char_length(soporte) <= 300),
  registrado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  creado          timestamptz not null default now()
);
create index on obras.gastos (proyecto_id, fecha);

create table obras.bitacora (
  id               uuid primary key default gen_random_uuid(),
  proyecto_id      uuid not null references obras.proyectos(id) on delete cascade,
  fecha            date not null default public.hoy(),
  titulo           text not null check (char_length(titulo) between 2 and 160),
  texto            text check (char_length(texto) <= 4000),
  visible_cliente  boolean not null default true,
  autor            uuid default auth.uid() references auth.users(id) on delete set null,
  creado           timestamptz not null default now()
);
create index on obras.bitacora (proyecto_id, fecha desc);

-- Fotos, videos, modelos 3D y documentos.
--   bucket 'obras'   (privado): solo miembros del proyecto, con enlaces firmados.
--   bucket 'publico' (público): lo que aparece en el sitio web.
--   url_externa: videos en YouTube/Vimeo o archivos grandes alojados fuera.
create table obras.medios (
  id               uuid primary key default gen_random_uuid(),
  proyecto_id      uuid not null references obras.proyectos(id) on delete cascade,
  bitacora_id      uuid references obras.bitacora(id) on delete set null,
  tipo             text not null check (tipo in ('foto', 'video', 'splat', 'documento')),
  etiqueta         text not null default 'general' check (etiqueta in ('general', 'antes', 'despues', 'portada')),
  bucket           text check (bucket in ('obras', 'publico')),
  ruta             text check (char_length(ruta) <= 300),
  url_externa      text check (url_externa ~ '^https://' and char_length(url_externa) <= 500),
  titulo           text check (char_length(titulo) <= 160),
  visible_cliente  boolean not null default true,
  publico          boolean not null default false,
  orden            int not null default 0,
  subido_por       uuid default auth.uid() references auth.users(id) on delete set null,
  creado           timestamptz not null default now(),
  check ((ruta is null) <> (url_externa is null)),
  check (ruta is null or bucket is not null),
  check (ruta is null or publico = (bucket = 'publico'))
);
create index on obras.medios (proyecto_id, orden);

-- Solicitudes de visita técnica desde el sitio (reemplaza public.solicitudes).
create table obras.solicitudes (
  id        bigint generated always as identity primary key,
  creado    timestamptz not null default now(),
  nombre    text not null check (char_length(nombre) between 1 and 120),
  telefono  text not null check (char_length(telefono) between 7 and 20),
  ciudad    text not null check (char_length(ciudad) <= 60),
  servicio  text check (char_length(servicio) <= 120),
  mensaje   text check (char_length(mensaje) <= 2000),
  origen    text check (char_length(origen) <= 300),
  estado    text not null default 'nueva' check (estado in ('nueva', 'contactada', 'visita', 'cotizada', 'ganada', 'perdida')),
  notas     text check (char_length(notas) <= 2000),
  proyecto_id uuid references obras.proyectos(id) on delete set null
);

-- Ajustes privados del panel (solo admin).
create table obras.ajustes (
  id           int primary key default 1 check (id = 1),
  deploy_hook  text check (deploy_hook is null or deploy_hook ~ '^https://'),
  actualizado  timestamptz not null default now()
);
insert into obras.ajustes default values;

-- Si ya existía public.solicitudes (database/001_solicitudes.sql), se copian.
do $$
begin
  if to_regclass('public.solicitudes') is not null then
    insert into obras.solicitudes (creado, nombre, telefono, ciudad, servicio, mensaje, origen, estado)
    select creado, nombre, telefono, ciudad, servicio, mensaje, origen, estado from public.solicitudes;
  end if;
end $$;

-- ───────────────────────── Funciones de acceso ─────────────────────────

create or replace function obras.rol_en(p uuid) returns text
language sql stable security definer set search_path = obras, public as $$
  select rol from obras.miembros where proyecto_id = p and user_id = auth.uid()
$$;

create or replace function obras.puede_ver(p uuid) returns boolean
language sql stable security definer set search_path = obras, public as $$
  select public.es_admin() or exists (select 1 from obras.miembros where proyecto_id = p and user_id = auth.uid())
$$;

create or replace function obras.es_equipo(p uuid) returns boolean
language sql stable security definer set search_path = obras, public as $$
  select public.es_admin() or exists (select 1 from obras.miembros where proyecto_id = p and user_id = auth.uid() and rol = 'residente')
$$;

create or replace function obras.es_cliente(p uuid) returns boolean
language sql stable security definer set search_path = obras, public as $$
  select exists (select 1 from obras.miembros where proyecto_id = p and user_id = auth.uid() and rol = 'cliente')
$$;

create or replace function obras.items_proyecto(p_item uuid) returns uuid
language sql stable security definer set search_path = obras, public as $$
  select proyecto_id from obras.items where id = p_item
$$;

-- Primer segmento de una ruta de Storage = id del proyecto.
create or replace function obras.proyecto_de_ruta(p_ruta text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(p_ruta, '/', 1)::uuid;
exception when others then
  return null;
end $$;

create or replace function obras.puede_ver_archivo(p_bucket text, p_ruta text) returns boolean
language sql stable security definer set search_path = obras, public as $$
  select case
    when p_bucket = 'publico' then true
    when public.es_admin() then true
    when obras.es_equipo(obras.proyecto_de_ruta(p_ruta)) then true
    else exists (
      select 1 from obras.medios m
      where m.bucket = p_bucket and m.ruta = p_ruta and m.visible_cliente
        and obras.es_cliente(m.proyecto_id)
    )
  end
$$;

-- ───────────────────────── Triggers ─────────────────────────

create or replace function obras.trg_proyecto() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if tg_op = 'INSERT' and new.codigo is null then
    new.codigo := 'OBR-' || to_char(public.hoy(), 'YYYY') || '-' || lpad(nextval('obras.proyectos_consecutivo')::text, 3, '0');
  end if;
  new.actualizado := now();
  return new;
end $$;
create trigger trg_proyecto before insert or update on obras.proyectos
  for each row execute function obras.trg_proyecto();

-- Avances: el proyecto sale del ítem, y nada se toca si su corte ya no es borrador.
create or replace function obras.trg_avance() returns trigger
language plpgsql security definer set search_path = obras, public as $$
declare v_estado text;
begin
  if tg_op in ('UPDATE', 'DELETE') and old.corte_id is not null then
    select estado into v_estado from obras.cortes where id = old.corte_id;
    if v_estado <> 'borrador' then
      raise exception 'CORTE_CERRADO: este avance pertenece a un corte %; reábrelo para modificarlo', v_estado;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;

  select proyecto_id into new.proyecto_id from obras.items where id = new.item_id;
  if new.proyecto_id is null then raise exception 'ITEM_INVALIDO: el ítem no existe'; end if;

  if new.corte_id is not null then
    select estado into v_estado from obras.cortes where id = new.corte_id and proyecto_id = new.proyecto_id;
    if v_estado is null then raise exception 'CORTE_INVALIDO: el corte no pertenece al proyecto'; end if;
    if v_estado <> 'borrador' and (tg_op = 'INSERT' or new.corte_id is distinct from old.corte_id) then
      raise exception 'CORTE_CERRADO: no se pueden agregar avances a un corte %', v_estado;
    end if;
  end if;
  return new;
end $$;
create trigger trg_avance before insert or update or delete on obras.avances
  for each row execute function obras.trg_avance();

-- Ítems: si ya hay avances en cortes aprobados, el valor unitario queda fijo
-- (cambiarlo alteraría actas ya cobradas). La cantidad presupuestada sí se puede ajustar.
create or replace function obras.trg_item() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if (tg_op = 'DELETE' or new.vr_mano_obra <> old.vr_mano_obra or new.vr_material <> old.vr_material or new.unidad <> old.unidad)
     and exists (select 1 from obras.avances a join obras.cortes c on c.id = a.corte_id
                 where a.item_id = old.id and c.estado <> 'borrador') then
    raise exception 'ITEM_CON_CORTES: este ítem ya tiene cortes aprobados; crea un ítem nuevo en lugar de cambiar su valor';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.proyecto_id <> old.proyecto_id then raise exception 'ITEM_INVALIDO: no se puede mover un ítem de proyecto'; end if;
  return new;
end $$;
create trigger trg_item before update or delete on obras.items
  for each row execute function obras.trg_item();

-- Cortes: solo se borra un borrador; el número no cambia.
create or replace function obras.trg_corte() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if tg_op = 'DELETE' then
    if old.estado <> 'borrador' then raise exception 'CORTE_CERRADO: solo se puede eliminar un corte en borrador'; end if;
    return old;
  end if;
  if new.numero <> old.numero or new.proyecto_id <> old.proyecto_id then
    raise exception 'CORTE_INVALIDO: el número y el proyecto del corte no cambian';
  end if;
  return new;
end $$;
create trigger trg_corte before update or delete on obras.cortes
  for each row execute function obras.trg_corte();

-- Total de un corte = Σ cantidad × (mano de obra + material).
create or replace function obras.total_corte(p_corte uuid) returns numeric
language sql stable security definer set search_path = obras, public as $$
  select coalesce(round(sum(a.cantidad * (i.vr_mano_obra + i.vr_material))), 0)
  from obras.avances a join obras.items i on i.id = a.item_id
  where a.corte_id = p_corte
$$;

-- Pagos: un pago asociado a un corte exige que esté aprobado, y el corte
-- pasa a "pagado" cuando la suma de sus pagos cubre su total.
create or replace function obras.trg_pago_valida() returns trigger
language plpgsql security definer set search_path = obras, public as $$
declare v_estado text;
begin
  if new.corte_id is not null then
    select estado into v_estado from obras.cortes where id = new.corte_id and proyecto_id = new.proyecto_id;
    if v_estado is null then raise exception 'CORTE_INVALIDO: el corte no pertenece al proyecto'; end if;
    if v_estado = 'borrador' then raise exception 'CORTE_BORRADOR: aprueba el corte antes de registrarle pagos'; end if;
  end if;
  return new;
end $$;
create trigger trg_pago_valida before insert or update on obras.pagos
  for each row execute function obras.trg_pago_valida();

create or replace function obras.fn_estado_pago_corte(p_corte uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_total numeric; v_pagado numeric;
begin
  if p_corte is null then return; end if;
  v_total := obras.total_corte(p_corte);
  select coalesce(sum(valor), 0) into v_pagado from obras.pagos where corte_id = p_corte;
  update obras.cortes
     set estado = case when v_total > 0 and v_pagado >= v_total then 'pagado' else 'aprobado' end
   where id = p_corte and estado in ('aprobado', 'pagado');
end $$;

create or replace function obras.trg_pago_estado() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if tg_op <> 'INSERT' then perform obras.fn_estado_pago_corte(old.corte_id); end if;
  if tg_op <> 'DELETE' and (tg_op = 'INSERT' or new.corte_id is distinct from old.corte_id or new.valor <> old.valor) then
    perform obras.fn_estado_pago_corte(new.corte_id);
  end if;
  return null;
end $$;
create trigger trg_pago_estado after insert or update or delete on obras.pagos
  for each row execute function obras.trg_pago_estado();

-- Usuario nuevo: crea su perfil y aplica las invitaciones pendientes a su correo.
create or replace function obras.trg_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  insert into obras.perfiles (id, email, nombre)
  values (new.id, lower(coalesce(new.email, '')), nullif(new.raw_user_meta_data ->> 'nombre', ''))
  on conflict (id) do nothing;
  insert into obras.miembros (proyecto_id, user_id, rol)
  select proyecto_id, new.id, rol from obras.invitaciones where email = lower(new.email)
  on conflict do nothing;
  delete from obras.invitaciones where email = lower(new.email);
  return new;
end $$;
create trigger obras_nuevo_usuario after insert on auth.users
  for each row execute function obras.trg_nuevo_usuario();

-- ───────────────────────── Seguridad por filas (RLS) ─────────────────────────

alter table obras.perfiles     enable row level security;
alter table obras.proyectos    enable row level security;
alter table obras.miembros     enable row level security;
alter table obras.invitaciones enable row level security;
alter table obras.items        enable row level security;
alter table obras.cortes       enable row level security;
alter table obras.avances      enable row level security;
alter table obras.pagos        enable row level security;
alter table obras.gastos       enable row level security;
alter table obras.bitacora     enable row level security;
alter table obras.medios       enable row level security;
alter table obras.solicitudes  enable row level security;
alter table obras.ajustes      enable row level security;

-- Perfiles: cada quien ve y edita el suyo; el admin ve todos.
create policy lee on obras.perfiles for select to authenticated using (id = auth.uid() or public.es_admin());
create policy edita on obras.perfiles for update to authenticated using (id = auth.uid() or public.es_admin()) with check (id = auth.uid() or public.es_admin());

-- Proyectos e ítems: miembros leen; solo el admin escribe.
create policy lee on obras.proyectos for select to authenticated using (obras.puede_ver(id));
create policy admin on obras.proyectos for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy lee on obras.items for select to authenticated using (obras.puede_ver(proyecto_id));
create policy admin on obras.items for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Miembros: cada quien ve sus vínculos; el admin los administra.
create policy lee on obras.miembros for select to authenticated using (user_id = auth.uid() or public.es_admin());
create policy admin on obras.miembros for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy admin on obras.invitaciones for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Cortes y pagos: admin y cliente (el residente no ve dinero).
create policy lee on obras.cortes for select to authenticated using (public.es_admin() or obras.es_cliente(proyecto_id));
create policy admin on obras.cortes for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy lee on obras.pagos for select to authenticated using (public.es_admin() or obras.es_cliente(proyecto_id));
create policy admin on obras.pagos for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Costos reales: solo admin.
create policy admin on obras.gastos for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Avances: todos los miembros leen; admin y residente registran.
-- El residente solo edita o borra lo suyo mientras no esté en un corte.
create policy lee on obras.avances for select to authenticated using (obras.puede_ver(proyecto_id));
create policy registra on obras.avances for insert to authenticated
  with check (obras.es_equipo(obras.items_proyecto(item_id)) and (public.es_admin() or (registrado_por = auth.uid() and corte_id is null)));
create policy edita on obras.avances for update to authenticated
  using (public.es_admin() or (registrado_por = auth.uid() and corte_id is null and obras.es_equipo(proyecto_id)))
  with check (public.es_admin() or (registrado_por = auth.uid() and corte_id is null and obras.es_equipo(obras.items_proyecto(item_id))));
create policy borra on obras.avances for delete to authenticated
  using (public.es_admin() or (registrado_por = auth.uid() and corte_id is null and obras.es_equipo(proyecto_id)));

-- Bitácora y archivos: el cliente solo ve lo marcado como visible.
create policy lee on obras.bitacora for select to authenticated
  using (obras.es_equipo(proyecto_id) or (visible_cliente and obras.es_cliente(proyecto_id)));
create policy registra on obras.bitacora for insert to authenticated
  with check (obras.es_equipo(proyecto_id) and (public.es_admin() or autor = auth.uid()));
create policy edita on obras.bitacora for update to authenticated
  using (public.es_admin() or (autor = auth.uid() and obras.es_equipo(proyecto_id)))
  with check (public.es_admin() or (autor = auth.uid() and obras.es_equipo(proyecto_id)));
create policy borra on obras.bitacora for delete to authenticated
  using (public.es_admin() or (autor = auth.uid() and obras.es_equipo(proyecto_id)));

create policy lee on obras.medios for select to authenticated
  using (obras.es_equipo(proyecto_id) or (visible_cliente and obras.es_cliente(proyecto_id)));
create policy registra on obras.medios for insert to authenticated
  with check (obras.es_equipo(proyecto_id) and (public.es_admin() or (subido_por = auth.uid() and not publico)));
create policy edita on obras.medios for update to authenticated
  using (public.es_admin() or (subido_por = auth.uid() and obras.es_equipo(proyecto_id)))
  with check (public.es_admin() or (subido_por = auth.uid() and not publico and obras.es_equipo(proyecto_id)));
create policy borra on obras.medios for delete to authenticated
  using (public.es_admin() or (subido_por = auth.uid() and obras.es_equipo(proyecto_id)));

-- Solicitudes: el visitante solo crea; el admin las gestiona.
create policy crea on obras.solicitudes for insert to anon, authenticated
  with check (estado = 'nueva' and notas is null and proyecto_id is null);
create policy admin on obras.solicitudes for all to authenticated using (public.es_admin()) with check (public.es_admin());

create policy admin on obras.ajustes for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- ───────────────────────── Vistas (respetan RLS) ─────────────────────────

-- Ítems con lo ejecutado.
create view obras.v_items with (security_invoker = true) as
select i.*,
       (i.vr_mano_obra + i.vr_material)                                  as vr_unitario,
       round(i.cantidad * (i.vr_mano_obra + i.vr_material))              as vr_presupuestado,
       coalesce(a.ejecutado, 0)                                          as ejecutado,
       round(coalesce(a.ejecutado, 0) * (i.vr_mano_obra + i.vr_material)) as vr_ejecutado,
       case when i.cantidad > 0 then round(coalesce(a.ejecutado, 0) / i.cantidad * 100, 1) end as pct
from obras.items i
left join (select item_id, sum(cantidad) as ejecutado from obras.avances group by item_id) a on a.item_id = i.id;

-- Cortes con su total.
create view obras.v_cortes with (security_invoker = true) as
select c.*,
       obras.total_corte(c.id) as total,
       (select coalesce(sum(p.valor), 0) from obras.pagos p where p.corte_id = c.id) as pagado,
       (select count(*) from obras.avances a where a.corte_id = c.id) as n_avances
from obras.cortes c;

-- Indicadores por proyecto. Los campos de dinero quedan en null para quien no debe verlos.
create view obras.v_proyectos with (security_invoker = true) as
with base as (
  select p.*,
         coalesce((select sum(vr_presupuestado) from obras.v_items vi where vi.proyecto_id = p.id), 0) as presupuestado,
         coalesce((select sum(vr_ejecutado) from obras.v_items vi where vi.proyecto_id = p.id), 0) as ejecutado,
         public.es_admin() as _admin,
         obras.rol_en(p.id) as mi_rol
  from obras.proyectos p
)
select b.id, b.codigo, b.nombre, b.cliente_nombre, b.ciudad, b.direccion, b.tipo, b.modalidad, b.estado,
       b.fecha_inicio, b.fecha_fin_prevista, b.fecha_fin_real, b.area, b.publico, b.slug, b.creado, b.actualizado,
       case when b._admin then 'admin' else b.mi_rol end as mi_rol,
       b.presupuestado,
       b.ejecutado,
       case when b.presupuestado > 0 then round(b.ejecutado / b.presupuestado * 100, 1) else 0 end as pct_ejecutado,
       case when b.fecha_inicio is not null and b.fecha_fin_prevista is not null then
         round(least(1, greatest(0, (coalesce(b.fecha_fin_real, public.hoy()) - b.fecha_inicio)::numeric
           / greatest(1, b.fecha_fin_prevista - b.fecha_inicio))) * 100, 1) end as pct_tiempo,
       case when b._admin or b.mi_rol = 'cliente' then
         (select coalesce(sum(obras.total_corte(c.id)), 0) from obras.cortes c where c.proyecto_id = b.id and c.estado <> 'borrador') end as facturado,
       case when b._admin or b.mi_rol = 'cliente' then
         (select coalesce(sum(valor), 0) from obras.pagos pg where pg.proyecto_id = b.id) end as pagado,
       case when b._admin then (select coalesce(sum(valor), 0) from obras.gastos g where g.proyecto_id = b.id) end as costo,
       (select count(*) from obras.v_items vi where vi.proyecto_id = b.id and vi.ejecutado > vi.cantidad) as items_excedidos
from base b;

-- ───────────────────────── Funciones (RPC) ─────────────────────────



-- Datos de la sesión: rol general, perfil y obras a las que tiene acceso.
create or replace function obras.mi_cuenta() returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_uid uuid := auth.uid(); v_email text;
begin
  if v_uid is null then raise exception 'NO_AUTORIZADO: inicia sesión'; end if;
  select email into v_email from auth.users where id = v_uid;
  insert into obras.perfiles (id, email) values (v_uid, lower(coalesce(v_email, ''))) on conflict (id) do nothing;
  -- Invitaciones hechas después de que la persona ya tenía cuenta.
  insert into obras.miembros (proyecto_id, user_id, rol)
  select proyecto_id, v_uid, rol from obras.invitaciones where email = lower(v_email) on conflict do nothing;
  delete from obras.invitaciones where email = lower(v_email);
  return jsonb_build_object(
    'es_admin', public.es_admin(),
    'perfil', (select to_jsonb(p) from obras.perfiles p where id = v_uid),
    'obras', coalesce((select jsonb_agg(jsonb_build_object('id', pr.id, 'nombre', pr.nombre, 'codigo', pr.codigo, 'rol', m.rol) order by pr.creado desc)
                       from obras.miembros m join obras.proyectos pr on pr.id = m.proyecto_id where m.user_id = v_uid), '[]'::jsonb)
  );
end $$;

-- Dar acceso a una obra por correo. Si la persona ya tiene cuenta, queda
-- vinculada; si no, la invitación se aplica cuando se registre con ese correo.
create or replace function obras.invitar(p_proyecto uuid, p_email text, p_rol text) returns text
language plpgsql security definer set search_path = obras, public as $$
declare v_email text := lower(trim(p_email)); v_uid uuid;
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'CORREO_INVALIDO: revisa el correo'; end if;
  if p_rol not in ('cliente', 'residente') then raise exception 'ROL_INVALIDO: el rol debe ser cliente o residente'; end if;
  if not exists (select 1 from obras.proyectos where id = p_proyecto) then raise exception 'PROYECTO_INVALIDO: el proyecto no existe'; end if;
  select id into v_uid from auth.users where lower(email) = v_email;
  if v_uid is not null then
    insert into obras.perfiles (id, email) values (v_uid, v_email) on conflict (id) do nothing;
    insert into obras.miembros (proyecto_id, user_id, rol) values (p_proyecto, v_uid, p_rol)
      on conflict (proyecto_id, user_id) do update set rol = excluded.rol;
    return 'vinculado';
  end if;
  insert into obras.invitaciones (proyecto_id, email, rol) values (p_proyecto, v_email, p_rol)
    on conflict (proyecto_id, email) do update set rol = excluded.rol;
  return 'invitado';
end $$;

-- Accesos de una obra (miembros con su correo + invitaciones pendientes).
create or replace function obras.accesos(p_proyecto uuid) returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  return jsonb_build_object(
    'miembros', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'rol', m.rol, 'email', pf.email, 'nombre', pf.nombre, 'telefono', pf.telefono) order by m.creado)
                          from obras.miembros m left join obras.perfiles pf on pf.id = m.user_id where m.proyecto_id = p_proyecto), '[]'::jsonb),
    'invitaciones', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'rol', i.rol, 'creado', i.creado) order by i.creado)
                              from obras.invitaciones i where i.proyecto_id = p_proyecto), '[]'::jsonb)
  );
end $$;

-- Crea un corte con todos los avances aún sin corte hasta la fecha indicada.
create or replace function obras.crear_corte(p_proyecto uuid, p_hasta date default null, p_observaciones text default null) returns uuid
language plpgsql security definer set search_path = obras, public as $$
declare v_id uuid; v_num int; v_hasta date := coalesce(p_hasta, public.hoy()); v_n int;
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  perform 1 from obras.proyectos where id = p_proyecto for update;
  if not found then raise exception 'PROYECTO_INVALIDO: el proyecto no existe'; end if;
  select count(*) into v_n from obras.avances where proyecto_id = p_proyecto and corte_id is null and fecha <= v_hasta;
  if v_n = 0 then raise exception 'SIN_AVANCES: no hay avances sin cortar hasta esa fecha'; end if;
  select coalesce(max(numero), 0) + 1 into v_num from obras.cortes where proyecto_id = p_proyecto;
  insert into obras.cortes (proyecto_id, numero, fecha, observaciones) values (p_proyecto, v_num, v_hasta, p_observaciones) returning id into v_id;
  update obras.avances set corte_id = v_id where proyecto_id = p_proyecto and corte_id is null and fecha <= v_hasta;
  return v_id;
end $$;

create or replace function obras.aprobar_corte(p_corte uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  update obras.cortes set estado = 'aprobado', aprobado_en = now() where id = p_corte and estado = 'borrador';
  if not found then raise exception 'CORTE_INVALIDO: solo se aprueba un corte en borrador'; end if;
  perform obras.fn_estado_pago_corte(p_corte);
end $$;

create or replace function obras.reabrir_corte(p_corte uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  if exists (select 1 from obras.pagos where corte_id = p_corte) then
    raise exception 'CORTE_CON_PAGOS: el corte tiene pagos asociados; desvincúlalos antes de reabrirlo';
  end if;
  update obras.cortes set estado = 'borrador', aprobado_en = null where id = p_corte and estado = 'aprobado';
  if not found then raise exception 'CORTE_INVALIDO: solo se reabre un corte aprobado'; end if;
end $$;

-- Portafolio para el sitio público (lo lee Astro al compilar).
create or replace function obras.portafolio() returns jsonb
language sql stable security definer set search_path = obras, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', p.slug, 'titulo', p.nombre, 'ciudad', p.ciudad, 'tipo', p.tipo, 'area', p.area,
    'duracion', p.duracion_txt, 'resumen', p.resumen_publico, 'alcance', to_jsonb(p.alcance),
    'destacado', p.destacado, 'camara', p.camara,
    'testimonio', case when p.testimonio is not null then jsonb_build_object('texto', p.testimonio, 'autor', coalesce(p.testimonio_autor, '')) end,
    'presupuesto', case when p.publicar_cifras and p.estado = 'terminada' then (
        select jsonb_build_object('presupuestado', coalesce(sum(round(i.cantidad * (i.vr_mano_obra + i.vr_material))), 0),
                                  'ejecutado', coalesce(sum(round(coalesce(a.ej, 0) * (i.vr_mano_obra + i.vr_material))), 0))
        from obras.items i left join (select item_id, sum(cantidad) ej from obras.avances group by item_id) a on a.item_id = i.id
        where i.proyecto_id = p.id) end,
    'medios', coalesce((select jsonb_agg(jsonb_build_object('tipo', m.tipo, 'etiqueta', m.etiqueta, 'ruta', m.ruta,
                                 'url', m.url_externa, 'titulo', m.titulo) order by m.orden, m.creado)
                        from obras.medios m where m.proyecto_id = p.id and m.publico), '[]'::jsonb)
  ) order by p.destacado desc, coalesce(p.fecha_fin_real, p.fecha_inicio, p.creado::date) desc), '[]'::jsonb)
  from obras.proyectos p where p.publico
$$;

-- URL del deploy hook (solo admin) para el botón "Publicar en el sitio".
create or replace function obras.deploy_hook() returns text
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo administradores'; end if;
  return (select deploy_hook from obras.ajustes where id = 1);
end $$;

-- ───────────────────────── Storage ─────────────────────────
-- Rutas: <id del proyecto>/<archivo>. 'publico' se sirve sin sesión.

insert into storage.buckets (id, name, public) values ('obras', 'obras', false), ('publico', 'publico', true)
on conflict (id) do nothing;

drop policy if exists obras_lee on storage.objects;
drop policy if exists obras_sube on storage.objects;
drop policy if exists obras_borra on storage.objects;
drop policy if exists obras_actualiza on storage.objects;

create policy obras_lee on storage.objects for select to authenticated
  using (bucket_id in ('obras', 'publico') and obras.puede_ver_archivo(bucket_id, name));
create policy obras_sube on storage.objects for insert to authenticated
  with check (
    (bucket_id = 'obras' and obras.es_equipo(obras.proyecto_de_ruta(name)))
    or (bucket_id = 'publico' and public.es_admin() and obras.proyecto_de_ruta(name) is not null)
  );
create policy obras_actualiza on storage.objects for update to authenticated
  using (bucket_id in ('obras', 'publico') and public.es_admin());
create policy obras_borra on storage.objects for delete to authenticated
  using (
    (bucket_id = 'obras' and obras.es_equipo(obras.proyecto_de_ruta(name)))
    or (bucket_id = 'publico' and public.es_admin())
  );

-- ───────────────────────── Permisos ─────────────────────────
-- Igual que en ACEVAR GROUP: nada expuesto por defecto, luego lo justo.

revoke all on all tables in schema obras from anon, authenticated;
revoke all on all functions in schema obras from public, anon, authenticated;
revoke all on all sequences in schema obras from anon, authenticated;

grant select, insert, update, delete on
  obras.proyectos, obras.items, obras.cortes, obras.avances, obras.pagos, obras.gastos,
  obras.bitacora, obras.medios, obras.miembros, obras.invitaciones, obras.solicitudes, obras.ajustes
  to authenticated;
grant select, update on obras.perfiles to authenticated;
grant select on obras.v_items, obras.v_cortes, obras.v_proyectos to authenticated;
grant insert on obras.solicitudes to anon;

grant execute on function obras.portafolio() to anon, authenticated;
grant execute on function
  obras.mi_cuenta(), obras.invitar(uuid, text, text), obras.accesos(uuid),
  obras.crear_corte(uuid, date, text), obras.aprobar_corte(uuid), obras.reabrir_corte(uuid),
  obras.deploy_hook(), obras.total_corte(uuid),
  -- Usadas dentro de políticas y vistas:
  obras.rol_en(uuid), obras.puede_ver(uuid), obras.es_equipo(uuid), obras.es_cliente(uuid),
  obras.items_proyecto(uuid), obras.proyecto_de_ruta(text), obras.puede_ver_archivo(text, text)
  to authenticated;

grant all on all tables in schema obras to service_role;
grant all on all sequences in schema obras to service_role;
grant execute on all functions in schema obras to service_role;

-- Que la API vea el esquema nuevo.
notify pgrst, 'reload schema';
