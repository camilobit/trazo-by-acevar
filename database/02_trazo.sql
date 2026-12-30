-- =====================================================================
-- Trazo by ACEVAR — 02 · Plataforma multiempresa (esquema `obras`)
--
-- Reemplaza 02_obras.sql y 03_seguridad.sql (versión de una sola empresa).
-- Requiere 01_base.sql. Después: 03_publico.sql.
-- Supabase > Integrations > Data API > Exposed schemas: `obras` (ya expuesto).
--
-- Niveles de acceso
--   Plataforma  public.admins = superadministrador. Crea y suspende empresas.
--               NO ve obras, clientes ni dinero de ninguna empresa, salvo que
--               el propietario le dé acceso de soporte temporal (solo lectura,
--               queda en la auditoría).
--   Empresa     propietario   todo, incluido el equipo y los datos de la empresa
--               administrador todas las obras, equipo (menos propietarios)
--               director      sus obras asignadas: presupuesto, avances, cortes,
--                             costos y accesos de clientes
--               residente     sus obras asignadas: avances, bitácora y fotos.
--                             NO ve precios ni dinero
--               contabilidad  todas las obras: pagos, costos e informes.
--                             No toca presupuestos ni avances
--   Obra        cliente       sus obras: avance, presupuesto, cortes, pagos y
--                             lo que el equipo marque como visible
--
-- Reglas que la base hace cumplir (no dependen del panel)
--   · Una empresa nunca ve datos de otra (pruebas en tests/trazo.test.sql).
--   · Propietario, administrador, contabilidad y superadmin necesitan la
--     verificación en dos pasos (sesión aal2) para ver o tocar cualquier dato.
--   · Pagos y costos no se editan ni se borran: se anulan con motivo.
--   · El residente nunca recibe valores: los precios salen solo por vistas
--     que los ocultan según el rol.
--   · Cada obra tiene su moneda (COP o USD) y su idioma (es o en). Sin
--     conversiones: los valores se guardan en la moneda de la obra.
-- =====================================================================

do $$
begin
  if to_regprocedure('public.hoy()') is null or to_regprocedure('public.es_admin()') is null
     or to_regclass('public.admins') is null then
    raise exception 'FALTA_01: ejecuta primero 01_base.sql en este proyecto.';
  end if;
  if to_regnamespace('obras') is not null then
    raise exception 'OBRAS_YA_EXISTE: el esquema obras ya existe. Si vienes de la versión anterior, ejecuta antes migraciones/00_pasar_a_multiempresa.sql.';
  end if;
end $$;

begin;

create schema obras;
grant usage on schema obras to anon, authenticated, service_role;

-- ───────────────────────── Plataforma y empresas ─────────────────────────

create table obras.empresas (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null check (char_length(nombre) between 2 and 120),
  pais         text not null default 'CO' check (pais in ('CO', 'US')),
  moneda       text not null default 'COP' check (moneda in ('COP', 'USD')),
  idioma       text not null default 'es' check (idioma in ('es', 'en')),
  prefijo      text not null default 'OBR' check (prefijo ~ '^[A-Z]{2,5}$'),
  consecutivo  int not null default 0,
  estado       text not null default 'activa' check (estado in ('activa', 'suspendida')),
  creado       timestamptz not null default now(),
  creado_por   uuid references auth.users(id) on delete set null
);

-- Ajustes de la plataforma (una fila). empresa_sitio = la empresa cuyas obras
-- públicas y solicitudes son las del sitio trazo.acevargroup.com.
create table obras.plataforma (
  id             int primary key default 1 check (id = 1),
  empresa_sitio  uuid references obras.empresas(id) on delete set null,
  deploy_hook    text check (deploy_hook is null or deploy_hook ~ '^https://'),
  actualizado    timestamptz not null default now()
);

create table obras.perfiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  email     text not null,
  nombre    text check (char_length(nombre) <= 120),
  telefono  text check (char_length(telefono) <= 20),
  idioma    text not null default 'es' check (idioma in ('es', 'en')),
  creado    timestamptz not null default now()
);

create table obras.miembros_empresa (
  empresa_id  uuid not null references obras.empresas(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  rol         text not null check (rol in ('propietario', 'administrador', 'director', 'residente', 'contabilidad')),
  creado      timestamptz not null default now(),
  creado_por  uuid references auth.users(id) on delete set null,
  primary key (empresa_id, user_id)
);
create index on obras.miembros_empresa (user_id);

-- Acceso de soporte que el propietario da al superadministrador (solo lectura).
create table obras.soporte (
  empresa_id    uuid primary key references obras.empresas(id) on delete cascade,
  hasta         timestamptz not null,
  otorgado_por  uuid references auth.users(id) on delete set null,
  creado        timestamptz not null default now()
);

create table obras.auditoria (
  id          bigint generated always as identity primary key,
  empresa_id  uuid references obras.empresas(id) on delete cascade,
  actor       uuid default auth.uid(),
  accion      text not null,
  detalle     jsonb not null default '{}',
  creado      timestamptz not null default now()
);
create index on obras.auditoria (empresa_id, creado desc);

-- Clientes de cada empresa (con o sin cuenta en la plataforma).
create table obras.clientes (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references obras.empresas(id) on delete cascade,
  nombre      text not null check (char_length(nombre) between 2 and 160),
  email       text check (email is null or (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  telefono    text check (char_length(telefono) <= 30),
  documento   text check (char_length(documento) <= 30),
  ciudad      text check (char_length(ciudad) <= 60),
  notas       text check (char_length(notas) <= 2000),
  user_id     uuid references auth.users(id) on delete set null,
  creado      timestamptz not null default now()
);
create unique index clientes_email_uk on obras.clientes (empresa_id, email) where email is not null;

-- ───────────────────────── Obras ─────────────────────────

create table obras.proyectos (
  id                  uuid primary key default gen_random_uuid(),
  empresa_id          uuid not null references obras.empresas(id) on delete restrict,
  codigo              text,
  nombre              text not null check (char_length(nombre) between 2 and 160),
  cliente_id          uuid references obras.clientes(id) on delete set null,
  ciudad              text not null check (char_length(ciudad) <= 60),
  direccion           text check (char_length(direccion) <= 200),
  tipo                text not null default 'Remodelación' check (char_length(tipo) <= 60),
  modalidad           text not null default 'mano_obra' check (modalidad in ('mano_obra', 'obra_completa')),
  estado              text not null default 'cotizacion' check (estado in ('cotizacion', 'ejecucion', 'suspendida', 'terminada')),
  moneda              text not null check (moneda in ('COP', 'USD')),
  idioma              text not null check (idioma in ('es', 'en')),
  fecha_inicio        date,
  fecha_fin_prevista  date,
  fecha_fin_real      date,
  area                numeric(10, 2) check (area >= 0),
  descripcion         text check (char_length(descripcion) <= 4000),
  -- Portafolio del sitio público (solo la empresa del sitio)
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
  unique (empresa_id, codigo),
  check (fecha_fin_prevista is null or fecha_inicio is null or fecha_fin_prevista >= fecha_inicio),
  check (not publico or (slug is not null and resumen_publico is not null))
);
create index on obras.proyectos (empresa_id);
create index on obras.proyectos (cliente_id);

-- Personas vinculadas a una obra: el cliente, y el equipo asignado (director o residente).
create table obras.miembros (
  proyecto_id  uuid not null references obras.proyectos(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  rol          text not null check (rol in ('cliente', 'equipo')),
  creado       timestamptz not null default now(),
  primary key (proyecto_id, user_id, rol)
);
create index on obras.miembros (user_id);

-- Invitaciones por enlace de un solo uso. Solo se guarda la huella del enlace.
--   proyecto_id nulo  → invitación al equipo de la empresa
--   proyecto_id lleno → invitación de un cliente a una obra
create table obras.invitaciones (
  id           uuid primary key default gen_random_uuid(),
  empresa_id   uuid not null references obras.empresas(id) on delete cascade,
  proyecto_id  uuid references obras.proyectos(id) on delete cascade,
  email        text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 160),
  rol          text not null check (rol in ('propietario', 'administrador', 'director', 'residente', 'contabilidad', 'cliente')),
  token_hash   text not null unique,
  expira       timestamptz not null default now() + interval '14 days',
  creado_por   uuid references auth.users(id) on delete set null,
  creado       timestamptz not null default now(),
  check ((rol = 'cliente') = (proyecto_id is not null))
);
create unique index invitaciones_equipo_uk on obras.invitaciones (empresa_id, email) where proyecto_id is null;
create unique index invitaciones_obra_uk on obras.invitaciones (proyecto_id, email) where proyecto_id is not null;

-- Presupuesto. Los valores van en la moneda de la obra (2 decimales para USD).
create table obras.items (
  id            uuid primary key default gen_random_uuid(),
  proyecto_id   uuid not null references obras.proyectos(id) on delete cascade,
  capitulo      text not null default 'General' check (char_length(capitulo) <= 80),
  codigo        text check (char_length(codigo) <= 20),
  descripcion   text not null check (char_length(descripcion) between 2 and 300),
  unidad        text not null check (char_length(unidad) between 1 and 12),
  cantidad      numeric(14, 2) not null check (cantidad >= 0),
  vr_mano_obra  numeric(14, 2) not null default 0 check (vr_mano_obra >= 0),
  vr_material   numeric(14, 2) not null default 0 check (vr_material >= 0),
  orden         int not null default 0,
  creado        timestamptz not null default now()
);
create index on obras.items (proyecto_id, orden);

create table obras.cortes (
  id             uuid primary key default gen_random_uuid(),
  proyecto_id    uuid not null references obras.proyectos(id) on delete cascade,
  numero         int not null,
  fecha          date not null default public.hoy(),
  estado         text not null default 'borrador' check (estado in ('borrador', 'aprobado', 'pagado')),
  observaciones  text check (char_length(observaciones) <= 2000),
  aprobado_en    timestamptz,
  aprobado_por   uuid references auth.users(id) on delete set null,
  creado         timestamptz not null default now(),
  unique (proyecto_id, numero)
);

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

-- Pagos del cliente. Inmutables: un error se corrige anulando y registrando de nuevo.
create table obras.pagos (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid not null references obras.proyectos(id) on delete restrict,
  fecha           date not null default public.hoy(),
  valor           numeric(14, 2) not null check (valor > 0),
  concepto        text not null default 'Abono' check (char_length(concepto) <= 160),
  medio           text check (char_length(medio) <= 40),
  referencia      text check (char_length(referencia) <= 80),
  corte_id        uuid references obras.cortes(id) on delete restrict,
  registrado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  creado          timestamptz not null default now(),
  anulado         boolean not null default false,
  anulado_en      timestamptz,
  anulado_por     uuid references auth.users(id) on delete set null,
  motivo_anulacion text check (char_length(motivo_anulacion) <= 300),
  check (not anulado or (anulado_en is not null and motivo_anulacion is not null))
);
create index on obras.pagos (proyecto_id);
create index on obras.pagos (corte_id);

-- Costos reales de la constructora. Inmutables, igual que los pagos.
create table obras.gastos (
  id              uuid primary key default gen_random_uuid(),
  proyecto_id     uuid not null references obras.proyectos(id) on delete restrict,
  fecha           date not null default public.hoy(),
  categoria       text not null check (categoria in ('mano_obra', 'materiales', 'equipos', 'transporte', 'administrativo', 'otros')),
  descripcion     text not null check (char_length(descripcion) between 2 and 200),
  proveedor       text check (char_length(proveedor) <= 120),
  valor           numeric(14, 2) not null check (valor > 0),
  item_id         uuid references obras.items(id) on delete set null,
  soporte         text check (char_length(soporte) <= 300),
  registrado_por  uuid default auth.uid() references auth.users(id) on delete set null,
  creado          timestamptz not null default now(),
  anulado         boolean not null default false,
  anulado_en      timestamptz,
  anulado_por     uuid references auth.users(id) on delete set null,
  motivo_anulacion text check (char_length(motivo_anulacion) <= 300),
  check (not anulado or (anulado_en is not null and motivo_anulacion is not null))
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

-- Solicitudes de visita desde el sitio público. Van a la empresa del sitio.
create table obras.solicitudes (
  id          bigint generated always as identity primary key,
  empresa_id  uuid references obras.empresas(id) on delete cascade,
  creado      timestamptz not null default now(),
  nombre      text not null check (char_length(nombre) between 1 and 120),
  telefono    text not null check (char_length(telefono) between 7 and 20),
  ciudad      text not null check (char_length(ciudad) <= 60),
  servicio    text check (char_length(servicio) <= 120),
  mensaje     text check (char_length(mensaje) <= 2000),
  origen      text check (char_length(origen) <= 300),
  estado      text not null default 'nueva' check (estado in ('nueva', 'contactada', 'visita', 'cotizada', 'ganada', 'perdida')),
  notas       text check (char_length(notas) <= 2000),
  proyecto_id uuid references obras.proyectos(id) on delete set null
);
create index on obras.solicitudes (empresa_id, creado desc);

-- ───────────────────────── Funciones de acceso ─────────────────────────
-- Todas SECURITY DEFINER con search_path fijo: las políticas las llaman sin recursión.

create function obras.aal2() returns boolean
language sql stable as $$ select coalesce(auth.jwt() ->> 'aal', '') = 'aal2' $$;

-- Superadministrador con la sesión verificada en dos pasos.
create function obras.es_super() returns boolean
language sql stable security definer set search_path = obras, public as $$
  select public.es_admin() and obras.aal2()
$$;

-- Rol de la persona en una empresa. Nulo si no pertenece, si la empresa está
-- suspendida, o si su rol exige verificación en dos pasos y la sesión no la tiene.
create function obras.rol_empresa(p_empresa uuid) returns text
language sql stable security definer set search_path = obras, public as $$
  select coalesce(
    (select case when m.rol in ('propietario', 'administrador', 'contabilidad') and not obras.aal2() then null else m.rol end
       from obras.miembros_empresa m join obras.empresas e on e.id = m.empresa_id
      where m.empresa_id = p_empresa and m.user_id = auth.uid() and e.estado = 'activa'),
    (select 'soporte' from obras.soporte s where s.empresa_id = p_empresa and s.hasta > now() and obras.es_super())
  )
$$;

create function obras.empresa_de(p uuid) returns uuid
language sql stable security definer set search_path = obras, public as $$
  select empresa_id from obras.proyectos where id = p
$$;

-- Rol de la persona en una obra.
create function obras.rol_obra(p uuid) returns text
language plpgsql stable security definer set search_path = obras, public as $$
declare v_emp uuid; v_estado text; r text;
begin
  if p is null or auth.uid() is null then return null; end if;
  select pr.empresa_id, e.estado into v_emp, v_estado
    from obras.proyectos pr join obras.empresas e on e.id = pr.empresa_id where pr.id = p;
  if v_emp is null then return null; end if;
  r := obras.rol_empresa(v_emp);
  if r in ('propietario', 'administrador', 'contabilidad', 'soporte') then return r; end if;
  if r in ('director', 'residente') and exists (
       select 1 from obras.miembros where proyecto_id = p and user_id = auth.uid() and rol = 'equipo') then
    return r;
  end if;
  if v_estado = 'activa' and exists (
       select 1 from obras.miembros where proyecto_id = p and user_id = auth.uid() and rol = 'cliente') then
    return 'cliente';
  end if;
  return null;
end $$;

-- Qué permite cada rol en una obra. Única fuente de verdad de los permisos.
create function obras.rol_puede(r text, accion text) returns boolean
language sql immutable as $$
  select coalesce(case accion
    when 'ver'      then r is not null
    when 'equipo'   then r in ('propietario', 'administrador', 'director', 'residente', 'contabilidad', 'soporte')
    when 'dinero'   then r in ('propietario', 'administrador', 'director', 'contabilidad', 'soporte', 'cliente')
    when 'costos'   then r in ('propietario', 'administrador', 'director', 'contabilidad', 'soporte')
    when 'editar'   then r in ('propietario', 'administrador', 'director')
    when 'campo'    then r in ('propietario', 'administrador', 'director', 'residente')
    when 'pagos'    then r in ('propietario', 'administrador', 'contabilidad')
    when 'gastos'   then r in ('propietario', 'administrador', 'director', 'contabilidad')
    when 'accesos'  then r in ('propietario', 'administrador', 'director')
    else false end, false)
$$;

create function obras.empresa_sitio() returns uuid
language sql stable security definer set search_path = obras, public as $$
  select empresa_sitio from obras.plataforma where id = 1
$$;

create function obras.puede(p uuid, accion text) returns boolean
language sql stable security definer set search_path = obras, public as $$
  select case when accion = 'publicar'
    then coalesce(obras.rol_obra(p) in ('propietario', 'administrador') and obras.empresa_de(p) = obras.empresa_sitio(), false)
    else obras.rol_puede(obras.rol_obra(p), accion) end
$$;

create function obras.puede_empresa(p_empresa uuid, accion text) returns boolean
language sql stable security definer set search_path = obras, public as $$
  select coalesce(case accion
    when 'ver'              then obras.rol_empresa(p_empresa) is not null
    when 'gestionar'        then obras.rol_empresa(p_empresa) in ('propietario', 'administrador')
    when 'propietario'      then obras.rol_empresa(p_empresa) = 'propietario'
    when 'clientes'         then obras.rol_empresa(p_empresa) in ('propietario', 'administrador', 'director', 'contabilidad', 'soporte')
    when 'clientes_editar'  then obras.rol_empresa(p_empresa) in ('propietario', 'administrador', 'director')
    else false end, false)
$$;

create function obras.permisos(p uuid) returns jsonb
language sql stable security definer set search_path = obras, public as $$
  with r as (select obras.rol_obra(p) as r)
  select jsonb_build_object(
    'editar', obras.rol_puede(r, 'editar'), 'campo', obras.rol_puede(r, 'campo'), 'dinero', obras.rol_puede(r, 'dinero'),
    'costos', obras.rol_puede(r, 'costos'), 'pagos', obras.rol_puede(r, 'pagos'), 'gastos', obras.rol_puede(r, 'gastos'),
    'accesos', obras.rol_puede(r, 'accesos'), 'equipo', obras.rol_puede(r, 'equipo'), 'publicar', obras.puede(p, 'publicar'))
  from r
$$;

create function obras.items_proyecto(p_item uuid) returns uuid
language sql stable security definer set search_path = obras, public as $$
  select proyecto_id from obras.items where id = p_item
$$;

create function obras.auditar(p_empresa uuid, p_accion text, p_detalle jsonb default '{}') returns void
language sql security definer set search_path = obras, public as $$
  insert into obras.auditoria (empresa_id, accion, detalle) values (p_empresa, p_accion, coalesce(p_detalle, '{}'))
$$;

create function obras.hash_token(p text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(p, ''), 'UTF8')), 'hex') $$;

-- 64 caracteres hexadecimales de dos UUID aleatorios (gen_random_uuid es nativo; no depende de pgcrypto).
create function obras.token_nuevo() returns text
language sql volatile as $$ select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') $$;

-- Archivos: primer segmento de la ruta = id de la obra.
create function obras.proyecto_de_ruta(p_ruta text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(p_ruta, '/', 1)::uuid;
exception when others then
  return null;
end $$;

create function obras.puede_ver_archivo(p_ruta text) returns boolean
language plpgsql stable security definer set search_path = obras, public as $$
declare p uuid := obras.proyecto_de_ruta(p_ruta); r text;
begin
  r := obras.rol_obra(p);
  if r is null then return false; end if;
  if split_part(p_ruta, '/', 2) = 'soportes' then return obras.rol_puede(r, 'costos'); end if;
  if obras.rol_puede(r, 'equipo') then return true; end if;
  return exists (select 1 from obras.medios m where m.bucket = 'obras' and m.ruta = p_ruta and m.visible_cliente and m.proyecto_id = p);
end $$;

-- ───────────────────────── Triggers ─────────────────────────

create function obras.trg_proyecto() returns trigger
language plpgsql security definer set search_path = obras, public as $$
declare e obras.empresas;
begin
  if tg_op = 'INSERT' then
    update obras.empresas set consecutivo = consecutivo + 1 where id = new.empresa_id returning * into e;
    if e.id is null then raise exception 'EMPRESA_INVALIDA: la empresa no existe'; end if;
    new.codigo := e.prefijo || '-' || to_char(public.hoy(), 'YYYY') || '-' || lpad(e.consecutivo::text, 3, '0');
    new.moneda := coalesce(new.moneda, e.moneda);
    new.idioma := coalesce(new.idioma, e.idioma);
    new.publico := false;   -- se publica después, desde la pestaña Sitio web
  else
    if new.empresa_id <> old.empresa_id or new.codigo is distinct from old.codigo then
      raise exception 'OBRA_INVALIDA: la empresa y el código de una obra no cambian';
    end if;
    if new.moneda <> old.moneda and (
         exists (select 1 from obras.items where proyecto_id = old.id and (vr_mano_obra > 0 or vr_material > 0))
         or exists (select 1 from obras.pagos where proyecto_id = old.id)
         or exists (select 1 from obras.gastos where proyecto_id = old.id)) then
      raise exception 'MONEDA_FIJA: la moneda no se puede cambiar cuando la obra ya tiene valores, pagos o costos';
    end if;
    if auth.uid() is not null and not obras.puede(old.id, 'publicar') and (
         new.publico, new.slug, new.resumen_publico, new.alcance, new.destacado, new.duracion_txt,
         new.publicar_cifras, new.testimonio, new.testimonio_autor, new.camara)
       is distinct from (
         old.publico, old.slug, old.resumen_publico, old.alcance, old.destacado, old.duracion_txt,
         old.publicar_cifras, old.testimonio, old.testimonio_autor, old.camara) then
      raise exception 'NO_AUTORIZADO: solo el propietario o un administrador de la empresa del sitio publica obras';
    end if;
  end if;
  if new.cliente_id is not null and not exists (select 1 from obras.clientes where id = new.cliente_id and empresa_id = new.empresa_id) then
    raise exception 'CLIENTE_INVALIDO: el cliente no pertenece a esta empresa';
  end if;
  new.actualizado := now();
  return new;
end $$;
create trigger trg_proyecto before insert or update on obras.proyectos
  for each row execute function obras.trg_proyecto();

create function obras.trg_proyecto_borra() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if exists (select 1 from obras.pagos where proyecto_id = old.id) or exists (select 1 from obras.gastos where proyecto_id = old.id)
     or exists (select 1 from obras.cortes where proyecto_id = old.id and estado <> 'borrador') then
    raise exception 'OBRA_CON_MOVIMIENTOS: la obra tiene cortes aprobados, pagos o costos; cámbiala a terminada o suspendida en lugar de borrarla';
  end if;
  return old;
end $$;
create trigger trg_proyecto_borra before delete on obras.proyectos
  for each row execute function obras.trg_proyecto_borra();

create function obras.trg_avance() returns trigger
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
    if v_estado is null then raise exception 'CORTE_INVALIDO: el corte no pertenece a la obra'; end if;
    if v_estado <> 'borrador' and (tg_op = 'INSERT' or new.corte_id is distinct from old.corte_id) then
      raise exception 'CORTE_CERRADO: no se pueden agregar avances a un corte %', v_estado;
    end if;
  end if;
  return new;
end $$;
create trigger trg_avance before insert or update or delete on obras.avances
  for each row execute function obras.trg_avance();

create function obras.trg_item() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if (tg_op = 'DELETE' or new.vr_mano_obra <> old.vr_mano_obra or new.vr_material <> old.vr_material or new.unidad <> old.unidad)
     and exists (select 1 from obras.avances a join obras.cortes c on c.id = a.corte_id
                 where a.item_id = old.id and c.estado <> 'borrador') then
    raise exception 'ITEM_CON_CORTES: este ítem ya tiene cortes aprobados; crea un ítem nuevo en lugar de cambiar su valor';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.proyecto_id <> old.proyecto_id then raise exception 'ITEM_INVALIDO: no se puede mover un ítem de obra'; end if;
  return new;
end $$;
create trigger trg_item before update or delete on obras.items
  for each row execute function obras.trg_item();

create function obras.trg_corte() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if tg_op = 'DELETE' then
    if old.estado <> 'borrador' then raise exception 'CORTE_CERRADO: solo se puede eliminar un corte en borrador'; end if;
    return old;
  end if;
  if new.numero <> old.numero or new.proyecto_id <> old.proyecto_id then
    raise exception 'CORTE_INVALIDO: el número y la obra del corte no cambian';
  end if;
  return new;
end $$;
create trigger trg_corte before update or delete on obras.cortes
  for each row execute function obras.trg_corte();

create function obras.valor_corte(p_corte uuid) returns numeric
language sql stable security definer set search_path = obras, public as $$
  select coalesce(round(sum(a.cantidad * (i.vr_mano_obra + i.vr_material)), 2), 0)
  from obras.avances a join obras.items i on i.id = a.item_id where a.corte_id = p_corte
$$;

create function obras.fn_estado_pago_corte(p_corte uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_total numeric; v_pagado numeric;
begin
  if p_corte is null then return; end if;
  v_total := obras.valor_corte(p_corte);
  select coalesce(sum(valor), 0) into v_pagado from obras.pagos where corte_id = p_corte and not anulado;
  update obras.cortes
     set estado = case when v_total > 0 and v_pagado >= v_total then 'pagado' else 'aprobado' end
   where id = p_corte and estado in ('aprobado', 'pagado');
end $$;

-- Pagos y costos: solo se insertan, y lo único que cambia después es la anulación.
create function obras.trg_inmutable() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'INMUTABLE: los % no se borran; anúlalo con un motivo', tg_table_name;
  end if;
  if old.anulado then raise exception 'INMUTABLE: este registro ya está anulado'; end if;
  if not new.anulado or (to_jsonb(new) - array['anulado', 'anulado_en', 'anulado_por', 'motivo_anulacion'])
                        is distinct from (to_jsonb(old) - array['anulado', 'anulado_en', 'anulado_por', 'motivo_anulacion']) then
    raise exception 'INMUTABLE: los % no se editan; anula el registro y crea uno nuevo', tg_table_name;
  end if;
  return new;
end $$;
create trigger trg_pago_inmutable before update or delete on obras.pagos
  for each row execute function obras.trg_inmutable();
create trigger trg_gasto_inmutable before update or delete on obras.gastos
  for each row execute function obras.trg_inmutable();

create function obras.trg_pago_valida() returns trigger
language plpgsql security definer set search_path = obras, public as $$
declare v_estado text;
begin
  if new.corte_id is not null then
    select estado into v_estado from obras.cortes where id = new.corte_id and proyecto_id = new.proyecto_id;
    if v_estado is null then raise exception 'CORTE_INVALIDO: el corte no pertenece a la obra'; end if;
    if v_estado = 'borrador' then raise exception 'CORTE_BORRADOR: aprueba el corte antes de registrarle pagos'; end if;
  end if;
  new.anulado := false; new.anulado_en := null; new.anulado_por := null; new.motivo_anulacion := null;
  new.registrado_por := coalesce(auth.uid(), new.registrado_por);
  return new;
end $$;
create trigger trg_pago_valida before insert on obras.pagos
  for each row execute function obras.trg_pago_valida();

create function obras.trg_gasto_valida() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if new.item_id is not null and obras.items_proyecto(new.item_id) is distinct from new.proyecto_id then
    raise exception 'ITEM_INVALIDO: la actividad no pertenece a la obra';
  end if;
  if new.soporte is not null and obras.proyecto_de_ruta(new.soporte) is distinct from new.proyecto_id then
    raise exception 'SOPORTE_INVALIDO: el soporte no pertenece a la obra';
  end if;
  new.anulado := false; new.anulado_en := null; new.anulado_por := null; new.motivo_anulacion := null;
  new.registrado_por := coalesce(auth.uid(), new.registrado_por);
  return new;
end $$;
create trigger trg_gasto_valida before insert on obras.gastos
  for each row execute function obras.trg_gasto_valida();

create function obras.trg_pago_estado() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  perform obras.fn_estado_pago_corte(new.corte_id);
  return null;
end $$;
create trigger trg_pago_estado after insert or update on obras.pagos
  for each row execute function obras.trg_pago_estado();

-- Solicitudes del sitio: siempre a la empresa del sitio, con límite anti-spam.
create function obras.trg_solicitud() returns trigger
language plpgsql security definer set search_path = obras, public as $$
declare rol text := auth.jwt() ->> 'role';
begin
  if tg_op = 'INSERT' then
    new.empresa_id := obras.empresa_sitio();
    if new.empresa_id is null then raise exception 'SIN_EMPRESA: el sitio aún no tiene empresa configurada'; end if;
    if rol is not null and rol <> 'service_role' then
      if (select count(*) from obras.solicitudes where telefono = new.telefono and creado > now() - interval '24 hours') >= 3 then
        raise exception 'DEMASIADOS_INTENTOS: ya recibimos tu solicitud; te contactaremos pronto';
      end if;
      if (select count(*) from obras.solicitudes where creado > now() - interval '1 hour') >= 40 then
        raise exception 'DEMASIADOS_INTENTOS: intenta de nuevo en un rato o escríbenos por WhatsApp';
      end if;
    end if;
  elsif new.empresa_id is distinct from old.empresa_id then
    raise exception 'SOLICITUD_INVALIDA: la empresa de una solicitud no cambia';
  end if;
  if new.proyecto_id is not null and obras.empresa_de(new.proyecto_id) is distinct from new.empresa_id then
    raise exception 'OBRA_INVALIDA: la obra no es de esta empresa';
  end if;
  return new;
end $$;
create trigger trg_solicitud before insert or update on obras.solicitudes
  for each row execute function obras.trg_solicitud();

-- El cliente de una obra se escoge de la lista de la empresa; el equipo asignado debe ser de la empresa.
create function obras.trg_miembro() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  if new.rol = 'equipo' and not exists (
       select 1 from obras.miembros_empresa m
        where m.empresa_id = obras.empresa_de(new.proyecto_id) and m.user_id = new.user_id and m.rol in ('director', 'residente')) then
    raise exception 'EQUIPO_INVALIDO: solo se asignan directores o residentes de la misma empresa';
  end if;
  return new;
end $$;
create trigger trg_miembro before insert or update on obras.miembros
  for each row execute function obras.trg_miembro();

create function obras.trg_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = obras, public as $$
begin
  insert into obras.perfiles (id, email, nombre)
  values (new.id, lower(coalesce(new.email, '')), nullif(left(new.raw_user_meta_data ->> 'nombre', 120), ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger obras_nuevo_usuario after insert on auth.users
  for each row execute function obras.trg_nuevo_usuario();

-- ───────────────────────── Seguridad por filas (RLS) ─────────────────────────

alter table obras.empresas         enable row level security;
alter table obras.plataforma       enable row level security;
alter table obras.perfiles         enable row level security;
alter table obras.miembros_empresa enable row level security;
alter table obras.soporte          enable row level security;
alter table obras.auditoria        enable row level security;
alter table obras.clientes         enable row level security;
alter table obras.proyectos        enable row level security;
alter table obras.miembros         enable row level security;
alter table obras.invitaciones     enable row level security;
alter table obras.items            enable row level security;
alter table obras.cortes           enable row level security;
alter table obras.avances          enable row level security;
alter table obras.pagos            enable row level security;
alter table obras.gastos           enable row level security;
alter table obras.bitacora         enable row level security;
alter table obras.medios           enable row level security;
alter table obras.solicitudes      enable row level security;
-- plataforma, soporte, auditoria e invitaciones no tienen políticas: solo se usan por funciones.

create policy lee on obras.empresas for select to authenticated
  using (obras.rol_empresa(id) is not null or obras.es_super());

create policy lee on obras.perfiles for select to authenticated using (id = auth.uid());
create policy edita on obras.perfiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy lee on obras.miembros_empresa for select to authenticated
  using (user_id = auth.uid() or obras.puede_empresa(empresa_id, 'ver'));

create policy lee on obras.clientes for select to authenticated using (obras.puede_empresa(empresa_id, 'clientes'));
create policy crea on obras.clientes for insert to authenticated with check (obras.puede_empresa(empresa_id, 'clientes_editar'));
create policy edita on obras.clientes for update to authenticated
  using (obras.puede_empresa(empresa_id, 'clientes_editar')) with check (obras.puede_empresa(empresa_id, 'clientes_editar'));
create policy borra on obras.clientes for delete to authenticated using (obras.puede_empresa(empresa_id, 'gestionar'));

create policy lee on obras.proyectos for select to authenticated using (obras.puede(id, 'ver'));
create policy crea on obras.proyectos for insert to authenticated with check (obras.puede_empresa(empresa_id, 'gestionar'));
create policy edita on obras.proyectos for update to authenticated using (obras.puede(id, 'editar')) with check (obras.puede(id, 'editar'));
create policy borra on obras.proyectos for delete to authenticated using (obras.puede_empresa(empresa_id, 'gestionar'));

create policy lee on obras.miembros for select to authenticated
  using (user_id = auth.uid() or obras.puede(proyecto_id, 'accesos') or obras.puede_empresa(obras.empresa_de(proyecto_id), 'gestionar'));

-- Ítems: se leen por la vista v_items (que oculta precios). En la tabla, el rol
-- authenticated solo tiene permiso de lectura sobre las columnas sin dinero.
create policy lee on obras.items for select to authenticated using (obras.puede(proyecto_id, 'ver'));
create policy crea on obras.items for insert to authenticated with check (obras.puede(proyecto_id, 'editar'));
create policy edita on obras.items for update to authenticated using (obras.puede(proyecto_id, 'editar')) with check (obras.puede(proyecto_id, 'editar'));
create policy borra on obras.items for delete to authenticated using (obras.puede(proyecto_id, 'editar'));

create policy lee on obras.cortes for select to authenticated using (obras.puede(proyecto_id, 'dinero'));
create policy edita on obras.cortes for update to authenticated using (obras.puede(proyecto_id, 'editar')) with check (obras.puede(proyecto_id, 'editar'));
create policy borra on obras.cortes for delete to authenticated using (obras.puede(proyecto_id, 'editar'));

create policy lee on obras.avances for select to authenticated using (obras.puede(proyecto_id, 'ver'));
create policy registra on obras.avances for insert to authenticated
  with check (obras.puede(obras.items_proyecto(item_id), 'campo') and registrado_por = auth.uid()
              and (corte_id is null or obras.puede(obras.items_proyecto(item_id), 'editar')));
create policy edita on obras.avances for update to authenticated
  using (obras.puede(proyecto_id, 'editar') or (registrado_por = auth.uid() and corte_id is null and obras.puede(proyecto_id, 'campo')))
  with check (obras.puede(obras.items_proyecto(item_id), 'editar') or (registrado_por = auth.uid() and corte_id is null and obras.puede(obras.items_proyecto(item_id), 'campo')));
create policy borra on obras.avances for delete to authenticated
  using (obras.puede(proyecto_id, 'editar') or (registrado_por = auth.uid() and corte_id is null and obras.puede(proyecto_id, 'campo')));

create policy lee on obras.pagos for select to authenticated using (obras.puede(proyecto_id, 'dinero'));
create policy registra on obras.pagos for insert to authenticated with check (obras.puede(proyecto_id, 'pagos'));

create policy lee on obras.gastos for select to authenticated using (obras.puede(proyecto_id, 'costos'));
create policy registra on obras.gastos for insert to authenticated with check (obras.puede(proyecto_id, 'gastos'));

create policy lee on obras.bitacora for select to authenticated
  using (obras.puede(proyecto_id, 'equipo') or (visible_cliente and obras.rol_obra(proyecto_id) = 'cliente'));
create policy registra on obras.bitacora for insert to authenticated
  with check (obras.puede(proyecto_id, 'campo') and autor = auth.uid());
create policy edita on obras.bitacora for update to authenticated
  using (obras.puede(proyecto_id, 'editar') or (autor = auth.uid() and obras.puede(proyecto_id, 'campo')))
  with check (obras.puede(proyecto_id, 'editar') or (autor = auth.uid() and obras.puede(proyecto_id, 'campo')));
create policy borra on obras.bitacora for delete to authenticated
  using (obras.puede(proyecto_id, 'editar') or (autor = auth.uid() and obras.puede(proyecto_id, 'campo')));

create policy lee on obras.medios for select to authenticated
  using (obras.puede(proyecto_id, 'equipo') or (visible_cliente and obras.rol_obra(proyecto_id) = 'cliente'));
create policy registra on obras.medios for insert to authenticated
  with check (obras.puede(proyecto_id, 'campo') and subido_por = auth.uid() and (not publico or obras.puede(proyecto_id, 'publicar')));
create policy edita on obras.medios for update to authenticated
  using (obras.puede(proyecto_id, 'editar') or (subido_por = auth.uid() and obras.puede(proyecto_id, 'campo')))
  with check ((obras.puede(proyecto_id, 'editar') or (subido_por = auth.uid() and obras.puede(proyecto_id, 'campo')))
              and (not publico or obras.puede(proyecto_id, 'publicar')));
create policy borra on obras.medios for delete to authenticated
  using (obras.puede(proyecto_id, 'editar') or (subido_por = auth.uid() and obras.puede(proyecto_id, 'campo')));

create policy crea on obras.solicitudes for insert to anon, authenticated
  with check (estado = 'nueva' and notas is null and proyecto_id is null);
create policy lee on obras.solicitudes for select to authenticated using (obras.puede_empresa(empresa_id, 'gestionar'));
create policy edita on obras.solicitudes for update to authenticated
  using (obras.puede_empresa(empresa_id, 'gestionar')) with check (obras.puede_empresa(empresa_id, 'gestionar'));

-- ───────────────────────── Vistas ─────────────────────────
-- Corren con permisos del dueño y filtran ellas mismas con rol_obra(): así
-- pueden ocultar columnas de dinero según el rol, cosa que RLS no hace.
-- (El linter de Supabase las marca como "security definer view": es intencional.)

create view obras.v_items with (security_invoker = false) as
select i.id, i.proyecto_id, i.capitulo, i.codigo, i.descripcion, i.unidad, i.cantidad, i.orden, i.creado,
       case when x.d then i.vr_mano_obra end                                                as vr_mano_obra,
       case when x.d then i.vr_material end                                                 as vr_material,
       case when x.d then i.vr_mano_obra + i.vr_material end                                as vr_unitario,
       case when x.d then round(i.cantidad * (i.vr_mano_obra + i.vr_material), 2) end       as vr_presupuestado,
       coalesce(a.ejecutado, 0)                                                             as ejecutado,
       case when x.d then round(coalesce(a.ejecutado, 0) * (i.vr_mano_obra + i.vr_material), 2) end as vr_ejecutado,
       case when i.cantidad > 0 then round(coalesce(a.ejecutado, 0) / i.cantidad * 100, 1) end      as pct
from obras.items i
cross join lateral (select obras.rol_obra(i.proyecto_id) as r) rr
cross join lateral (select obras.rol_puede(rr.r, 'dinero') as d) x
left join (select item_id, sum(cantidad) as ejecutado from obras.avances group by item_id) a on a.item_id = i.id
where rr.r is not null;

create view obras.v_cortes with (security_invoker = false) as
select c.*,
       obras.valor_corte(c.id) as total,
       (select coalesce(sum(p.valor), 0) from obras.pagos p where p.corte_id = c.id and not p.anulado) as pagado,
       (select count(*) from obras.avances a where a.corte_id = c.id) as n_avances
from obras.cortes c
where obras.puede(c.proyecto_id, 'dinero');

create view obras.v_proyectos with (security_invoker = false) as
with base as (
  select p.*, rr.r,
         coalesce((select sum(i.cantidad * (i.vr_mano_obra + i.vr_material)) from obras.items i where i.proyecto_id = p.id), 0) as _pres,
         coalesce((select sum(a.cantidad * (i.vr_mano_obra + i.vr_material)) from obras.avances a join obras.items i on i.id = a.item_id where a.proyecto_id = p.id), 0) as _ejec
  from obras.proyectos p
  cross join lateral (select obras.rol_obra(p.id) as r) rr
  where rr.r is not null
)
select b.id, b.empresa_id, e.nombre as empresa_nombre, b.codigo, b.nombre, b.cliente_id, c.nombre as cliente_nombre,
       b.ciudad, b.direccion, b.tipo, b.modalidad, b.estado, b.moneda, b.idioma,
       b.fecha_inicio, b.fecha_fin_prevista, b.fecha_fin_real, b.area, b.publico, b.slug, b.creado, b.actualizado,
       b.r as mi_rol,
       obras.permisos(b.id) as permisos,
       (b.empresa_id = obras.empresa_sitio()) as es_sitio,
       case when obras.rol_puede(b.r, 'dinero') then round(b._pres, 2) end as presupuestado,
       case when obras.rol_puede(b.r, 'dinero') then round(b._ejec, 2) end as ejecutado,
       case when b._pres > 0 then round(b._ejec / b._pres * 100, 1) else 0 end as pct_ejecutado,
       case when b.fecha_inicio is not null and b.fecha_fin_prevista is not null then
         round(least(1, greatest(0, (coalesce(b.fecha_fin_real, public.hoy()) - b.fecha_inicio)::numeric
           / greatest(1, b.fecha_fin_prevista - b.fecha_inicio))) * 100, 1) end as pct_tiempo,
       case when obras.rol_puede(b.r, 'dinero') then
         (select coalesce(sum(obras.valor_corte(k.id)), 0) from obras.cortes k where k.proyecto_id = b.id and k.estado <> 'borrador') end as facturado,
       case when obras.rol_puede(b.r, 'dinero') then
         (select coalesce(sum(valor), 0) from obras.pagos pg where pg.proyecto_id = b.id and not pg.anulado) end as pagado,
       case when obras.rol_puede(b.r, 'costos') then
         (select coalesce(sum(valor), 0) from obras.gastos g where g.proyecto_id = b.id and not g.anulado) end as costo,
       (select count(*) from obras.items i where i.proyecto_id = b.id
          and i.cantidad < coalesce((select sum(a.cantidad) from obras.avances a where a.item_id = i.id), 0)) as items_excedidos
from base b
join obras.empresas e on e.id = b.empresa_id
left join obras.clientes c on c.id = b.cliente_id;

-- ───────────────────────── Funciones: cuenta ─────────────────────────

create function obras.mi_cuenta() returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_uid uuid := auth.uid(); v_email text; v_super boolean := public.es_admin(); v_mfa boolean;
begin
  if v_uid is null then raise exception 'NO_AUTORIZADO: inicia sesión'; end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  insert into obras.perfiles (id, email) values (v_uid, coalesce(v_email, '')) on conflict (id) do nothing;
  v_mfa := v_super or exists (
    select 1 from obras.miembros_empresa m join obras.empresas e on e.id = m.empresa_id
     where m.user_id = v_uid and e.estado = 'activa' and m.rol in ('propietario', 'administrador', 'contabilidad'));
  return jsonb_build_object(
    'perfil', (select to_jsonb(p) from obras.perfiles p where id = v_uid),
    'es_super', v_super,
    'aal', coalesce(auth.jwt() ->> 'aal', 'aal1'),
    'mfa_requerido', v_mfa,
    'empresas', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.nombre, 'rol', m.rol, 'estado', e.estado, 'moneda', e.moneda,
                                          'idioma', e.idioma, 'pais', e.pais, 'es_sitio', e.id = obras.empresa_sitio()) order by e.nombre)
        from obras.miembros_empresa m join obras.empresas e on e.id = m.empresa_id where m.user_id = v_uid), '[]'::jsonb),
    'soporte', case when obras.es_super() then coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.nombre, 'rol', 'soporte', 'estado', e.estado, 'moneda', e.moneda,
                                          'idioma', e.idioma, 'pais', e.pais, 'hasta', s.hasta, 'es_sitio', e.id = obras.empresa_sitio()))
        from obras.soporte s join obras.empresas e on e.id = s.empresa_id where s.hasta > now()), '[]'::jsonb) else '[]'::jsonb end,
    'obras_cliente', coalesce((
      select jsonb_agg(jsonb_build_object('id', pr.id, 'nombre', pr.nombre, 'codigo', pr.codigo, 'empresa', e.nombre) order by pr.creado desc)
        from obras.miembros mi join obras.proyectos pr on pr.id = mi.proyecto_id join obras.empresas e on e.id = pr.empresa_id
       where mi.user_id = v_uid and mi.rol = 'cliente' and e.estado = 'activa'), '[]'::jsonb)
  );
end $$;

create function obras.guardar_perfil(p_nombre text, p_telefono text, p_idioma text) returns void
language plpgsql security definer set search_path = obras, public as $$
begin
  if auth.uid() is null then raise exception 'NO_AUTORIZADO: inicia sesión'; end if;
  update obras.perfiles set nombre = nullif(left(trim(coalesce(p_nombre, '')), 120), ''),
         telefono = nullif(left(trim(coalesce(p_telefono, '')), 20), ''),
         idioma = case when p_idioma in ('es', 'en') then p_idioma else idioma end
   where id = auth.uid();
end $$;

-- ───────────────────────── Funciones: plataforma (superadmin) ─────────────────────────

create function obras.exige_super() returns void
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not public.es_admin() then raise exception 'NO_AUTORIZADO: solo el superadministrador'; end if;
  if not obras.aal2() then raise exception 'MFA_REQUERIDO: confirma con tu app autenticadora'; end if;
end $$;

-- Lista de empresas sin datos de obras, clientes ni dinero.
create function obras.empresas_plataforma() returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
begin
  perform obras.exige_super();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', e.id, 'nombre', e.nombre, 'pais', e.pais, 'moneda', e.moneda, 'idioma', e.idioma, 'estado', e.estado, 'creado', e.creado,
      'es_sitio', e.id = obras.empresa_sitio(),
      'obras', (select count(*) from obras.proyectos p where p.empresa_id = e.id),
      'personas', (select count(*) from obras.miembros_empresa m where m.empresa_id = e.id),
      'propietarios', coalesce((select jsonb_agg(pf.email) from obras.miembros_empresa m join obras.perfiles pf on pf.id = m.user_id
                                 where m.empresa_id = e.id and m.rol = 'propietario'), '[]'::jsonb),
      'invitacion_pendiente', (select i.email from obras.invitaciones i where i.empresa_id = e.id and i.proyecto_id is null and i.rol = 'propietario' limit 1),
      'soporte_hasta', (select s.hasta from obras.soporte s where s.empresa_id = e.id and s.hasta > now())
    ) order by e.creado) from obras.empresas e), '[]'::jsonb);
end $$;

create function obras.crear_empresa(p_nombre text, p_pais text, p_moneda text, p_idioma text, p_email_propietario text) returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_id uuid; v_email text := lower(trim(coalesce(p_email_propietario, ''))); v_mio text; v_token text;
begin
  perform obras.exige_super();
  if char_length(trim(coalesce(p_nombre, ''))) < 2 then raise exception 'NOMBRE_INVALIDO: escribe el nombre de la empresa'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'CORREO_INVALIDO: revisa el correo del propietario'; end if;
  insert into obras.empresas (nombre, pais, moneda, idioma, creado_por)
  values (trim(p_nombre), coalesce(p_pais, 'CO'), coalesce(p_moneda, 'COP'), coalesce(p_idioma, 'es'), auth.uid())
  returning id into v_id;
  select lower(email) into v_mio from auth.users where id = auth.uid();
  if v_email = v_mio then
    insert into obras.miembros_empresa (empresa_id, user_id, rol, creado_por) values (v_id, auth.uid(), 'propietario', auth.uid());
  else
    v_token := obras.token_nuevo();
    insert into obras.invitaciones (empresa_id, email, rol, token_hash, creado_por)
    values (v_id, v_email, 'propietario', obras.hash_token(v_token), auth.uid());
  end if;
  perform obras.auditar(v_id, 'empresa_creada', jsonb_build_object('nombre', trim(p_nombre), 'propietario', v_email));
  return jsonb_build_object('empresa_id', v_id, 'token', v_token, 'email', v_email, 'expira', now() + interval '14 days');
end $$;

-- Nuevo enlace para el propietario de una empresa que aún no tiene propietario.
create function obras.reinvitar_propietario(p_empresa uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); v_token text := obras.token_nuevo();
begin
  perform obras.exige_super();
  if exists (select 1 from obras.miembros_empresa where empresa_id = p_empresa and rol = 'propietario') then
    raise exception 'YA_TIENE_PROPIETARIO: esta empresa ya tiene propietario; él gestiona su equipo';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'CORREO_INVALIDO: revisa el correo'; end if;
  delete from obras.invitaciones where empresa_id = p_empresa and proyecto_id is null and rol = 'propietario';
  insert into obras.invitaciones (empresa_id, email, rol, token_hash, creado_por)
  values (p_empresa, v_email, 'propietario', obras.hash_token(v_token), auth.uid())
  on conflict (empresa_id, email) where proyecto_id is null
  do update set rol = 'propietario', token_hash = excluded.token_hash, expira = now() + interval '14 days', creado = now(), creado_por = auth.uid();
  perform obras.auditar(p_empresa, 'propietario_reinvitado', jsonb_build_object('email', v_email));
  return jsonb_build_object('token', v_token, 'email', v_email, 'expira', now() + interval '14 days');
end $$;

create function obras.cambiar_estado_empresa(p_empresa uuid, p_estado text) returns void
language plpgsql security definer set search_path = obras, public as $$
begin
  perform obras.exige_super();
  if p_estado not in ('activa', 'suspendida') then raise exception 'ESTADO_INVALIDO: activa o suspendida'; end if;
  if p_estado = 'suspendida' and p_empresa = obras.empresa_sitio() then
    raise exception 'EMPRESA_SITIO: no puedes suspender la empresa del sitio público';
  end if;
  update obras.empresas set estado = p_estado where id = p_empresa;
  if not found then raise exception 'EMPRESA_INVALIDA: la empresa no existe'; end if;
  perform obras.auditar(p_empresa, 'empresa_' || p_estado);
end $$;

create function obras.ajustes_plataforma() returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
begin
  perform obras.exige_super();
  return (select jsonb_build_object('empresa_sitio', empresa_sitio, 'deploy_hook', deploy_hook) from obras.plataforma where id = 1);
end $$;

create function obras.guardar_plataforma(p_empresa_sitio uuid, p_deploy_hook text) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_hook text := nullif(trim(coalesce(p_deploy_hook, '')), '');
begin
  perform obras.exige_super();
  if v_hook is not null and v_hook !~ '^https://api\.cloudflare\.com/client/v4/pages/webhooks/deploy_hooks/[A-Za-z0-9-]+$' then
    raise exception 'HOOK_INVALIDO: el Deploy Hook de Cloudflare empieza por https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/';
  end if;
  if p_empresa_sitio is not null and not exists (select 1 from obras.empresas where id = p_empresa_sitio and estado = 'activa') then
    raise exception 'EMPRESA_INVALIDA: elige una empresa activa';
  end if;
  update obras.plataforma set empresa_sitio = p_empresa_sitio, deploy_hook = v_hook, actualizado = now() where id = 1;
  perform obras.auditar(null, 'plataforma_ajustes', jsonb_build_object('empresa_sitio', p_empresa_sitio, 'hook', v_hook is not null));
end $$;

-- ───────────────────────── Funciones: empresa ─────────────────────────

create function obras.guardar_empresa(p_empresa uuid, p_nombre text, p_moneda text, p_idioma text, p_prefijo text) returns void
language plpgsql security definer set search_path = obras, public as $$
begin
  if not obras.puede_empresa(p_empresa, 'propietario') then raise exception 'NO_AUTORIZADO: solo el propietario'; end if;
  update obras.empresas set nombre = trim(p_nombre), moneda = p_moneda, idioma = p_idioma, prefijo = upper(trim(p_prefijo))
   where id = p_empresa;
  perform obras.auditar(p_empresa, 'empresa_editada', jsonb_build_object('nombre', trim(p_nombre), 'moneda', p_moneda, 'idioma', p_idioma));
end $$;

-- Equipo de la empresa con invitaciones pendientes y si cada persona activó el doble factor.
create function obras.equipo(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = obras, public, auth as $$
begin
  if not obras.puede_empresa(p_empresa, 'gestionar') then raise exception 'NO_AUTORIZADO: solo propietario o administrador'; end if;
  return jsonb_build_object(
    'miembros', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'rol', m.rol, 'email', pf.email, 'nombre', pf.nombre, 'telefono', pf.telefono, 'desde', m.creado,
        'mfa', exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status::text = 'verified'),
        'obras', coalesce((select jsonb_agg(mi.proyecto_id) from obras.miembros mi join obras.proyectos p on p.id = mi.proyecto_id
                            where mi.user_id = m.user_id and mi.rol = 'equipo' and p.empresa_id = p_empresa), '[]'::jsonb)
      ) order by array_position(array['propietario','administrador','director','contabilidad','residente'], m.rol), pf.email)
      from obras.miembros_empresa m left join obras.perfiles pf on pf.id = m.user_id where m.empresa_id = p_empresa), '[]'::jsonb),
    'invitaciones', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'rol', i.rol, 'expira', i.expira,
                                'vencida', i.expira < now()) order by i.creado)
      from obras.invitaciones i where i.empresa_id = p_empresa and i.proyecto_id is null), '[]'::jsonb),
    'obras', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'codigo', p.codigo, 'estado', p.estado) order by p.creado desc)
      from obras.proyectos p where p.empresa_id = p_empresa), '[]'::jsonb)
  );
end $$;

create function obras.invitar_equipo(p_empresa uuid, p_email text, p_rol text) returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); v_token text := obras.token_nuevo(); v_mi text := obras.rol_empresa(p_empresa);
begin
  if v_mi not in ('propietario', 'administrador') or v_mi is null then raise exception 'NO_AUTORIZADO: solo propietario o administrador'; end if;
  if p_rol not in ('propietario', 'administrador', 'director', 'residente', 'contabilidad') then raise exception 'ROL_INVALIDO: rol no válido'; end if;
  if p_rol = 'propietario' and v_mi <> 'propietario' then raise exception 'NO_AUTORIZADO: solo un propietario invita a otro propietario'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 160 then raise exception 'CORREO_INVALIDO: revisa el correo'; end if;
  if exists (select 1 from obras.miembros_empresa m join obras.perfiles pf on pf.id = m.user_id where m.empresa_id = p_empresa and pf.email = v_email) then
    raise exception 'YA_ES_MIEMBRO: esa persona ya está en el equipo; cámbiale el rol desde la lista';
  end if;
  insert into obras.invitaciones (empresa_id, email, rol, token_hash, creado_por)
  values (p_empresa, v_email, p_rol, obras.hash_token(v_token), auth.uid())
  on conflict (empresa_id, email) where proyecto_id is null
  do update set rol = excluded.rol, token_hash = excluded.token_hash, expira = now() + interval '14 days', creado = now(), creado_por = auth.uid();
  perform obras.auditar(p_empresa, 'equipo_invitado', jsonb_build_object('email', v_email, 'rol', p_rol));
  return jsonb_build_object('token', v_token, 'email', v_email, 'rol', p_rol, 'expira', now() + interval '14 days');
end $$;

create function obras.cambiar_rol(p_empresa uuid, p_user uuid, p_rol text) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_mi text := obras.rol_empresa(p_empresa); v_actual text;
begin
  if v_mi is null or v_mi not in ('propietario', 'administrador') then raise exception 'NO_AUTORIZADO: solo propietario o administrador'; end if;
  if p_rol not in ('propietario', 'administrador', 'director', 'residente', 'contabilidad') then raise exception 'ROL_INVALIDO: rol no válido'; end if;
  select rol into v_actual from obras.miembros_empresa where empresa_id = p_empresa and user_id = p_user for update;
  if v_actual is null then raise exception 'MIEMBRO_INVALIDO: esa persona no está en el equipo'; end if;
  if v_mi <> 'propietario' and (v_actual = 'propietario' or p_rol = 'propietario') then
    raise exception 'NO_AUTORIZADO: solo un propietario cambia o asigna el rol de propietario';
  end if;
  if v_actual = 'propietario' and p_rol <> 'propietario'
     and (select count(*) from obras.miembros_empresa where empresa_id = p_empresa and rol = 'propietario') = 1 then
    raise exception 'ULTIMO_PROPIETARIO: la empresa necesita al menos un propietario';
  end if;
  update obras.miembros_empresa set rol = p_rol where empresa_id = p_empresa and user_id = p_user;
  if p_rol not in ('director', 'residente') then
    delete from obras.miembros mi using obras.proyectos p
     where mi.proyecto_id = p.id and p.empresa_id = p_empresa and mi.user_id = p_user and mi.rol = 'equipo';
  end if;
  perform obras.auditar(p_empresa, 'rol_cambiado', jsonb_build_object('user_id', p_user, 'de', v_actual, 'a', p_rol));
end $$;

create function obras.quitar_miembro(p_empresa uuid, p_user uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_mi text := obras.rol_empresa(p_empresa); v_actual text;
begin
  if v_mi is null or v_mi not in ('propietario', 'administrador') then raise exception 'NO_AUTORIZADO: solo propietario o administrador'; end if;
  select rol into v_actual from obras.miembros_empresa where empresa_id = p_empresa and user_id = p_user for update;
  if v_actual is null then return; end if;
  if v_actual = 'propietario' and v_mi <> 'propietario' then raise exception 'NO_AUTORIZADO: solo un propietario quita a otro propietario'; end if;
  if v_actual = 'propietario' and (select count(*) from obras.miembros_empresa where empresa_id = p_empresa and rol = 'propietario') = 1 then
    raise exception 'ULTIMO_PROPIETARIO: la empresa necesita al menos un propietario';
  end if;
  delete from obras.miembros mi using obras.proyectos p
   where mi.proyecto_id = p.id and p.empresa_id = p_empresa and mi.user_id = p_user and mi.rol = 'equipo';
  delete from obras.miembros_empresa where empresa_id = p_empresa and user_id = p_user;
  perform obras.auditar(p_empresa, 'miembro_quitado', jsonb_build_object('user_id', p_user, 'rol', v_actual));
end $$;

-- Asigna o quita un director o residente de una obra.
create function obras.asignar_obra(p_proyecto uuid, p_user uuid, p_asignar boolean) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_emp uuid := obras.empresa_de(p_proyecto);
begin
  if v_emp is null or not obras.puede_empresa(v_emp, 'gestionar') then raise exception 'NO_AUTORIZADO: solo propietario o administrador'; end if;
  if p_asignar then
    insert into obras.miembros (proyecto_id, user_id, rol) values (p_proyecto, p_user, 'equipo') on conflict do nothing;
  else
    delete from obras.miembros where proyecto_id = p_proyecto and user_id = p_user and rol = 'equipo';
  end if;
  perform obras.auditar(v_emp, case when p_asignar then 'obra_asignada' else 'obra_desasignada' end,
                        jsonb_build_object('proyecto_id', p_proyecto, 'user_id', p_user));
end $$;

create function obras.cancelar_invitacion(p_id uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
declare i obras.invitaciones;
begin
  select * into i from obras.invitaciones where id = p_id;
  if i.id is null then return; end if;
  if (i.proyecto_id is null and not (obras.puede_empresa(i.empresa_id, 'gestionar') or (i.rol = 'propietario' and obras.es_super())))
     or (i.proyecto_id is not null and not obras.puede(i.proyecto_id, 'accesos')) then
    raise exception 'NO_AUTORIZADO: no puedes cancelar esta invitación';
  end if;
  delete from obras.invitaciones where id = p_id;
end $$;

-- Acceso de soporte para el superadministrador (solo lectura), de 1 a 72 horas.
create function obras.dar_soporte(p_empresa uuid, p_horas int) returns timestamptz
language plpgsql security definer set search_path = obras, public as $$
declare v_hasta timestamptz := now() + make_interval(hours => least(greatest(coalesce(p_horas, 24), 1), 72));
begin
  if not obras.puede_empresa(p_empresa, 'propietario') then raise exception 'NO_AUTORIZADO: solo el propietario'; end if;
  insert into obras.soporte (empresa_id, hasta, otorgado_por) values (p_empresa, v_hasta, auth.uid())
  on conflict (empresa_id) do update set hasta = excluded.hasta, otorgado_por = excluded.otorgado_por, creado = now();
  perform obras.auditar(p_empresa, 'soporte_otorgado', jsonb_build_object('hasta', v_hasta));
  return v_hasta;
end $$;

create function obras.quitar_soporte(p_empresa uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
begin
  if not (obras.puede_empresa(p_empresa, 'propietario') or obras.es_super()) then raise exception 'NO_AUTORIZADO: solo el propietario'; end if;
  delete from obras.soporte where empresa_id = p_empresa;
  perform obras.auditar(p_empresa, 'soporte_retirado');
end $$;

create function obras.estado_soporte(p_empresa uuid) returns timestamptz
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not obras.puede_empresa(p_empresa, 'propietario') then raise exception 'NO_AUTORIZADO: solo el propietario'; end if;
  return (select hasta from obras.soporte where empresa_id = p_empresa and hasta > now());
end $$;

create function obras.auditoria_empresa(p_empresa uuid, p_limite int default 100) returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not (obras.puede_empresa(p_empresa, 'propietario') or obras.es_super()) then raise exception 'NO_AUTORIZADO: solo el propietario'; end if;
  return coalesce((select jsonb_agg(x order by x.creado desc) from (
    select a.creado, a.accion, a.detalle, pf.email as actor
      from obras.auditoria a left join obras.perfiles pf on pf.id = a.actor
     where a.empresa_id = p_empresa order by a.creado desc limit least(greatest(coalesce(p_limite, 100), 1), 500)) x), '[]'::jsonb);
end $$;

-- Clientes de la empresa con sus obras y si ya tienen cuenta.
create function obras.clientes_empresa(p_empresa uuid) returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not obras.puede_empresa(p_empresa, 'clientes') then raise exception 'NO_AUTORIZADO: no tienes acceso a los clientes'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'nombre', c.nombre, 'email', c.email, 'telefono', c.telefono, 'documento', c.documento, 'ciudad', c.ciudad,
      'notas', c.notas, 'con_cuenta', c.user_id is not null, 'creado', c.creado,
      'obras', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre, 'codigo', p.codigo, 'estado', p.estado,
                                    'acceso', exists (select 1 from obras.miembros mi where mi.proyecto_id = p.id and mi.rol = 'cliente'
                                                         and mi.user_id = c.user_id)) order by p.creado desc)
                          from obras.proyectos p where p.cliente_id = c.id and obras.puede(p.id, 'ver')), '[]'::jsonb)
    ) order by c.nombre) from obras.clientes c where c.empresa_id = p_empresa), '[]'::jsonb);
end $$;

-- ───────────────────────── Funciones: accesos a obras ─────────────────────────

create function obras.invitar_cliente(p_proyecto uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_email text := lower(trim(coalesce(p_email, ''))); v_token text := obras.token_nuevo(); v_emp uuid := obras.empresa_de(p_proyecto);
begin
  if not obras.puede(p_proyecto, 'accesos') then raise exception 'NO_AUTORIZADO: no puedes dar acceso a esta obra'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 160 then raise exception 'CORREO_INVALIDO: revisa el correo'; end if;
  insert into obras.invitaciones (empresa_id, proyecto_id, email, rol, token_hash, creado_por)
  values (v_emp, p_proyecto, v_email, 'cliente', obras.hash_token(v_token), auth.uid())
  on conflict (proyecto_id, email) where proyecto_id is not null
  do update set token_hash = excluded.token_hash, expira = now() + interval '14 days', creado = now(), creado_por = auth.uid();
  perform obras.auditar(v_emp, 'cliente_invitado', jsonb_build_object('proyecto_id', p_proyecto, 'email', v_email));
  return jsonb_build_object('token', v_token, 'email', v_email, 'rol', 'cliente', 'expira', now() + interval '14 days');
end $$;

create function obras.accesos(p_proyecto uuid) returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not obras.puede(p_proyecto, 'accesos') then raise exception 'NO_AUTORIZADO: no puedes ver los accesos de esta obra'; end if;
  return jsonb_build_object(
    'clientes', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', pf.email, 'nombre', pf.nombre, 'telefono', pf.telefono) order by m.creado)
                          from obras.miembros m left join obras.perfiles pf on pf.id = m.user_id
                         where m.proyecto_id = p_proyecto and m.rol = 'cliente'), '[]'::jsonb),
    'equipo', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'email', pf.email, 'nombre', pf.nombre, 'rol', me.rol) order by pf.email)
                          from obras.miembros m join obras.miembros_empresa me on me.user_id = m.user_id and me.empresa_id = obras.empresa_de(p_proyecto)
                          left join obras.perfiles pf on pf.id = m.user_id
                         where m.proyecto_id = p_proyecto and m.rol = 'equipo'), '[]'::jsonb),
    'invitaciones', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'rol', i.rol, 'expira', i.expira, 'vencida', i.expira < now()) order by i.creado)
                              from obras.invitaciones i where i.proyecto_id = p_proyecto), '[]'::jsonb)
  );
end $$;

create function obras.quitar_cliente(p_proyecto uuid, p_user uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
begin
  if not obras.puede(p_proyecto, 'accesos') then raise exception 'NO_AUTORIZADO: no puedes quitar accesos de esta obra'; end if;
  delete from obras.miembros where proyecto_id = p_proyecto and user_id = p_user and rol = 'cliente';
  perform obras.auditar(obras.empresa_de(p_proyecto), 'cliente_quitado', jsonb_build_object('proyecto_id', p_proyecto, 'user_id', p_user));
end $$;

-- La persona abre el enlace con su sesión iniciada. Debe ser la cuenta del correo invitado.
create function obras.aceptar_invitacion(p_token text) returns jsonb
language plpgsql security definer set search_path = obras, public as $$
declare v_uid uuid := auth.uid(); v_email text; i obras.invitaciones; v_actual text;
begin
  if v_uid is null then raise exception 'NO_AUTORIZADO: inicia sesión para aceptar la invitación'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'INVITACION_INVALIDA: el enlace no es válido'; end if;
  select * into i from obras.invitaciones where token_hash = obras.hash_token(p_token) for update;
  if i.id is null then raise exception 'INVITACION_INVALIDA: el enlace no es válido o ya se usó'; end if;
  if i.expira < now() then raise exception 'INVITACION_VENCIDA: el enlace venció; pide uno nuevo'; end if;
  select lower(email) into v_email from auth.users where id = v_uid;
  if v_email is distinct from i.email then
    raise exception 'CORREO_DISTINTO: esta invitación es para %; entra con esa cuenta', regexp_replace(i.email, '^(.)[^@]*', '\1•••');
  end if;
  insert into obras.perfiles (id, email) values (v_uid, v_email) on conflict (id) do nothing;
  if i.proyecto_id is null then
    select rol into v_actual from obras.miembros_empresa where empresa_id = i.empresa_id and user_id = v_uid;
    if v_actual is null then
      insert into obras.miembros_empresa (empresa_id, user_id, rol, creado_por) values (i.empresa_id, v_uid, i.rol, i.creado_por);
    elsif v_actual <> 'propietario' then
      update obras.miembros_empresa set rol = i.rol where empresa_id = i.empresa_id and user_id = v_uid;
    end if;
  else
    insert into obras.miembros (proyecto_id, user_id, rol) values (i.proyecto_id, v_uid, 'cliente') on conflict do nothing;
    update obras.clientes set user_id = v_uid where empresa_id = i.empresa_id and email = v_email and user_id is null;
  end if;
  delete from obras.invitaciones where id = i.id;
  perform obras.auditar(i.empresa_id, 'invitacion_aceptada', jsonb_build_object('email', v_email, 'rol', i.rol, 'proyecto_id', i.proyecto_id));
  return jsonb_build_object('empresa_id', i.empresa_id, 'proyecto_id', i.proyecto_id, 'rol', i.rol);
end $$;

-- ───────────────────────── Funciones: control de obra ─────────────────────────

create function obras.crear_corte(p_proyecto uuid, p_hasta date default null, p_observaciones text default null) returns uuid
language plpgsql security definer set search_path = obras, public as $$
declare v_id uuid; v_num int; v_hasta date := coalesce(p_hasta, public.hoy()); v_n int;
begin
  if not obras.puede(p_proyecto, 'editar') then raise exception 'NO_AUTORIZADO: no puedes crear cortes en esta obra'; end if;
  perform 1 from obras.proyectos where id = p_proyecto for update;
  select count(*) into v_n from obras.avances where proyecto_id = p_proyecto and corte_id is null and fecha <= v_hasta;
  if v_n = 0 then raise exception 'SIN_AVANCES: no hay avances sin cortar hasta esa fecha'; end if;
  select coalesce(max(numero), 0) + 1 into v_num from obras.cortes where proyecto_id = p_proyecto;
  insert into obras.cortes (proyecto_id, numero, fecha, observaciones) values (p_proyecto, v_num, v_hasta, p_observaciones) returning id into v_id;
  update obras.avances set corte_id = v_id where proyecto_id = p_proyecto and corte_id is null and fecha <= v_hasta;
  return v_id;
end $$;

create function obras.aprobar_corte(p_corte uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_p uuid := (select proyecto_id from obras.cortes where id = p_corte);
begin
  if not obras.puede(v_p, 'editar') then raise exception 'NO_AUTORIZADO: no puedes aprobar cortes en esta obra'; end if;
  update obras.cortes set estado = 'aprobado', aprobado_en = now(), aprobado_por = auth.uid() where id = p_corte and estado = 'borrador';
  if not found then raise exception 'CORTE_INVALIDO: solo se aprueba un corte en borrador'; end if;
  perform obras.fn_estado_pago_corte(p_corte);
  perform obras.auditar(obras.empresa_de(v_p), 'corte_aprobado', jsonb_build_object('corte_id', p_corte, 'valor', obras.valor_corte(p_corte)));
end $$;

create function obras.reabrir_corte(p_corte uuid) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v_p uuid := (select proyecto_id from obras.cortes where id = p_corte);
begin
  if not obras.puede(v_p, 'editar') then raise exception 'NO_AUTORIZADO: no puedes reabrir cortes en esta obra'; end if;
  if exists (select 1 from obras.pagos where corte_id = p_corte and not anulado) then
    raise exception 'CORTE_CON_PAGOS: el corte tiene pagos vigentes; anúlalos antes de reabrirlo';
  end if;
  update obras.cortes set estado = 'borrador', aprobado_en = null, aprobado_por = null where id = p_corte and estado = 'aprobado';
  if not found then raise exception 'CORTE_INVALIDO: solo se reabre un corte aprobado'; end if;
  perform obras.auditar(obras.empresa_de(v_p), 'corte_reabierto', jsonb_build_object('corte_id', p_corte));
end $$;

create function obras.anular_pago(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v obras.pagos;
begin
  select * into v from obras.pagos where id = p_id for update;
  if v.id is null or not obras.puede(v.proyecto_id, 'pagos') then raise exception 'NO_AUTORIZADO: no puedes anular este pago'; end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'MOTIVO_REQUERIDO: escribe por qué se anula (mínimo 5 caracteres)'; end if;
  update obras.pagos set anulado = true, anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(trim(p_motivo), 300) where id = p_id;
  perform obras.auditar(obras.empresa_de(v.proyecto_id), 'pago_anulado',
    jsonb_build_object('pago_id', p_id, 'proyecto_id', v.proyecto_id, 'valor', v.valor, 'motivo', left(trim(p_motivo), 300)));
end $$;

create function obras.anular_gasto(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = obras, public as $$
declare v obras.gastos;
begin
  select * into v from obras.gastos where id = p_id for update;
  if v.id is null or not obras.puede(v.proyecto_id, 'pagos') then raise exception 'NO_AUTORIZADO: no puedes anular este costo'; end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'MOTIVO_REQUERIDO: escribe por qué se anula (mínimo 5 caracteres)'; end if;
  update obras.gastos set anulado = true, anulado_en = now(), anulado_por = auth.uid(), motivo_anulacion = left(trim(p_motivo), 300) where id = p_id;
  perform obras.auditar(obras.empresa_de(v.proyecto_id), 'costo_anulado',
    jsonb_build_object('gasto_id', p_id, 'proyecto_id', v.proyecto_id, 'valor', v.valor, 'motivo', left(trim(p_motivo), 300)));
end $$;

-- Curva de avance y avance por capítulo, en porcentaje (sirve para todos los roles, sin revelar precios).
create function obras.indicadores(p_proyecto uuid) returns jsonb
language plpgsql stable security definer set search_path = obras, public as $$
declare v_total numeric;
begin
  if not obras.puede(p_proyecto, 'ver') then raise exception 'NO_AUTORIZADO: no tienes acceso a esta obra'; end if;
  select coalesce(sum(cantidad * (vr_mano_obra + vr_material)), 0) into v_total from obras.items where proyecto_id = p_proyecto;
  return jsonb_build_object(
    'curva', case when v_total > 0 then coalesce((
      select jsonb_agg(jsonb_build_object('fecha', d2.fecha, 'pct', round(d2.acum / v_total * 100, 2)) order by d2.fecha)
        from (select d.fecha, sum(d.v) over (order by d.fecha) acum
                from (select a.fecha, sum(a.cantidad * (i.vr_mano_obra + i.vr_material)) v
                        from obras.avances a join obras.items i on i.id = a.item_id where a.proyecto_id = p_proyecto group by a.fecha) d) d2), '[]'::jsonb)
      else '[]'::jsonb end,
    'capitulos', coalesce((
      select jsonb_agg(jsonb_build_object('capitulo', c.capitulo,
               'pct', case when c.pres > 0 then round(c.ej / c.pres * 100, 1)
                           when c.cant > 0 then round(c.ej_cant / c.cant * 100, 1) else 0 end) order by c.primero)
        from (select i.capitulo, min(i.orden) primero,
                     sum(i.cantidad * (i.vr_mano_obra + i.vr_material)) pres, sum(i.cantidad) cant,
                     sum(coalesce(a.ej, 0) * (i.vr_mano_obra + i.vr_material)) ej, sum(coalesce(a.ej, 0)) ej_cant
                from obras.items i left join (select item_id, sum(cantidad) ej from obras.avances group by item_id) a on a.item_id = i.id
               where i.proyecto_id = p_proyecto group by i.capitulo) c), '[]'::jsonb)
  );
end $$;

-- Portafolio para el sitio público: solo obras de la empresa del sitio.
create function obras.portafolio() returns jsonb
language sql stable security definer set search_path = obras, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', p.slug, 'titulo', p.nombre, 'ciudad', p.ciudad, 'tipo', p.tipo, 'area', p.area, 'moneda', p.moneda,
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
  from obras.proyectos p
  join obras.empresas e on e.id = p.empresa_id and e.estado = 'activa'
  where p.publico and p.empresa_id = obras.empresa_sitio()
$$;

create function obras.deploy_hook() returns text
language plpgsql stable security definer set search_path = obras, public as $$
begin
  if not (obras.es_super() or obras.puede_empresa(obras.empresa_sitio(), 'gestionar')) then
    raise exception 'NO_AUTORIZADO: solo la empresa del sitio publica en la web';
  end if;
  return (select deploy_hook from obras.plataforma where id = 1);
end $$;

-- ───────────────────────── Storage ─────────────────────────
-- Rutas: <id de la obra>/<archivo>  ·  soportes de costos: <id de la obra>/soportes/<archivo>

insert into storage.buckets (id, name, public) values ('obras', 'obras', false), ('publico', 'publico', true)
on conflict (id) do nothing;

do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'storage' and table_name = 'buckets' and column_name = 'allowed_mime_types') then
    update storage.buckets set file_size_limit = 52428800,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','image/heic','image/heif',
                                 'video/mp4','video/quicktime','video/webm','application/pdf','application/octet-stream']
      where id = 'obras';
    update storage.buckets set file_size_limit = 52428800,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm','application/octet-stream']
      where id = 'publico';
  end if;
end $$;

drop policy if exists obras_lee on storage.objects;
drop policy if exists obras_sube on storage.objects;
drop policy if exists obras_actualiza on storage.objects;
drop policy if exists obras_borra on storage.objects;

create policy obras_lee on storage.objects for select to authenticated using (
  (bucket_id = 'obras' and obras.puede_ver_archivo(name))
  or (bucket_id = 'publico' and obras.puede(obras.proyecto_de_ruta(name), 'publicar')));
create policy obras_sube on storage.objects for insert to authenticated with check (
  (bucket_id = 'obras' and split_part(name, '/', 2) = 'soportes' and obras.puede(obras.proyecto_de_ruta(name), 'gastos'))
  or (bucket_id = 'obras' and split_part(name, '/', 2) <> 'soportes' and obras.puede(obras.proyecto_de_ruta(name), 'campo'))
  or (bucket_id = 'publico' and obras.puede(obras.proyecto_de_ruta(name), 'publicar')));
create policy obras_actualiza on storage.objects for update to authenticated using (
  (bucket_id = 'obras' and split_part(name, '/', 2) <> 'soportes' and obras.puede(obras.proyecto_de_ruta(name), 'editar'))
  or (bucket_id = 'publico' and obras.puede(obras.proyecto_de_ruta(name), 'publicar')));
-- Los soportes de costos no se borran (los costos son inmutables).
create policy obras_borra on storage.objects for delete to authenticated using (
  (bucket_id = 'obras' and split_part(name, '/', 2) <> 'soportes'
     and (obras.puede(obras.proyecto_de_ruta(name), 'editar') or (owner = auth.uid() and obras.puede(obras.proyecto_de_ruta(name), 'campo'))))
  or (bucket_id = 'publico' and obras.puede(obras.proyecto_de_ruta(name), 'publicar')));

-- ───────────────────────── Permisos ─────────────────────────

revoke all on all tables in schema obras from anon, authenticated;
revoke all on all functions in schema obras from public, anon, authenticated;
revoke all on all sequences in schema obras from anon, authenticated;

grant select on obras.empresas, obras.miembros_empresa, obras.proyectos, obras.miembros, obras.cortes,
                obras.avances, obras.pagos, obras.gastos, obras.bitacora, obras.medios, obras.solicitudes, obras.clientes
  to authenticated;
grant select (id, email, nombre, telefono, idioma, creado) on obras.perfiles to authenticated;
-- Ítems: lectura solo de columnas sin dinero (los valores salen por v_items).
grant select (id, proyecto_id, capitulo, codigo, descripcion, unidad, cantidad, orden, creado) on obras.items to authenticated;
grant insert, update, delete on obras.items to authenticated;
grant insert, update, delete on obras.proyectos, obras.avances, obras.bitacora, obras.medios, obras.clientes to authenticated;
grant insert on obras.pagos, obras.gastos to authenticated;
grant update (observaciones) on obras.cortes to authenticated;
grant delete on obras.cortes to authenticated;
grant update (estado, notas, proyecto_id) on obras.solicitudes to authenticated;
grant select on obras.v_items, obras.v_cortes, obras.v_proyectos to authenticated;
grant insert (nombre, telefono, ciudad, servicio, mensaje, origen) on obras.solicitudes to anon, authenticated;

grant execute on function obras.portafolio() to anon, authenticated;
grant execute on function
  obras.mi_cuenta(), obras.guardar_perfil(text, text, text),
  obras.empresas_plataforma(), obras.crear_empresa(text, text, text, text, text), obras.reinvitar_propietario(uuid, text),
  obras.cambiar_estado_empresa(uuid, text), obras.ajustes_plataforma(), obras.guardar_plataforma(uuid, text),
  obras.guardar_empresa(uuid, text, text, text, text), obras.equipo(uuid), obras.invitar_equipo(uuid, text, text),
  obras.cambiar_rol(uuid, uuid, text), obras.quitar_miembro(uuid, uuid), obras.asignar_obra(uuid, uuid, boolean),
  obras.cancelar_invitacion(uuid), obras.dar_soporte(uuid, int), obras.quitar_soporte(uuid), obras.estado_soporte(uuid),
  obras.auditoria_empresa(uuid, int), obras.clientes_empresa(uuid),
  obras.invitar_cliente(uuid, text), obras.accesos(uuid), obras.quitar_cliente(uuid, uuid), obras.aceptar_invitacion(text),
  obras.crear_corte(uuid, date, text), obras.aprobar_corte(uuid), obras.reabrir_corte(uuid),
  obras.anular_pago(uuid, text), obras.anular_gasto(uuid, text), obras.indicadores(uuid), obras.deploy_hook(),
  -- usadas dentro de políticas y vistas
  obras.aal2(), obras.es_super(), obras.rol_empresa(uuid), obras.empresa_de(uuid), obras.rol_obra(uuid),
  obras.rol_puede(text, text), obras.empresa_sitio(), obras.puede(uuid, text), obras.puede_empresa(uuid, text),
  obras.permisos(uuid), obras.items_proyecto(uuid), obras.proyecto_de_ruta(text), obras.puede_ver_archivo(text),
  obras.valor_corte(uuid)
  to authenticated;

grant all on all tables in schema obras to service_role;
grant all on all sequences in schema obras to service_role;
grant execute on all functions in schema obras to service_role;

-- ───────────────────────── Datos iniciales ─────────────────────────
-- Empresa 1: Trazo. Los superadministradores actuales quedan como sus propietarios,
-- y es la empresa del sitio público.
insert into obras.plataforma default values;
with e as (
  insert into obras.empresas (nombre, pais, moneda, idioma, prefijo) values ('Trazo', 'CO', 'COP', 'es', 'TRZ') returning id
)
update obras.plataforma set empresa_sitio = (select id from e) where id = 1;
insert into obras.miembros_empresa (empresa_id, user_id, rol)
select (select empresa_sitio from obras.plataforma), a.user_id, 'propietario' from public.admins a;
insert into obras.perfiles (id, email)
select u.id, lower(coalesce(u.email, '')) from auth.users u on conflict (id) do nothing;

notify pgrst, 'reload schema';
commit;
