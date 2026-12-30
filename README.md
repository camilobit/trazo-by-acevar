# Trazo by ACEVAR

Obra clara, metro a metro. Dos aplicaciones en un mismo repositorio, con **su propia base de datos en Supabase** (no comparte nada con ACEVAR GROUP salvo el dominio):

| Parte | Carpeta | Dirección | Qué es |
|---|---|---|---|
| Sitio público | raíz (Astro) | `trazo.acevargroup.com` | Servicios, cómo cobramos, proyectos, formulario de visita técnica |
| Panel | `panel/` (React + Vite) | `app.trazo.acevargroup.com` | Presupuesto, avances, cortes, pagos, costos, bitácora y fotos. El cliente entra a ver su obra |

Hosting: **Cloudflare Pages** (gratis). Base de datos y autenticación: **Supabase** (gratis al empezar). No necesita un servidor aparte: lo que corre en el servidor vive en la base (funciones y permisos por fila).

> Plan gratis de Supabase: máximo **2 proyectos activos por cuenta** (ACEVAR GROUP + Trazo ya son 2), se **pausa tras 7 días sin uso** y no guarda respaldos descargables. Con clientes pagando, pasa Trazo a Pro (USD 25/mes).

---

## Plataforma multiempresa

Trazo atiende a varias constructoras en una sola base, sin que ninguna vea los datos de otra:

| Nivel | Rol | Qué hace |
|---|---|---|
| Plataforma | **Superadministrador** (`public.admins`) | Crea y suspende empresas. **No ve** obras, clientes ni dinero de ninguna, salvo acceso de soporte temporal que le abra el propietario (solo lectura, queda registrado) |
| Empresa | **Propietario** | Todo: equipo, datos de la empresa, soporte, registro de cambios |
| | **Administrador** | Todas las obras y el equipo (menos propietarios) |
| | **Director de obra** | Sus obras asignadas: presupuesto, avances, cortes, costos y acceso de clientes |
| | **Residente** | Sus obras asignadas: avances, bitácora y fotos. **Nunca recibe precios** |
| | **Contabilidad** | Todas las obras: pagos, costos e informes. No edita presupuestos |
| Obra | **Cliente** | Sus obras (puede tener varias, incluso de distintas empresas) |

- Propietario, administrador, contabilidad y superadministrador **deben** usar verificación en dos pasos: sin ella, la base no les entrega ningún dato.
- Pagos y costos **no se editan ni se borran**: se anulan con motivo y quedan en el historial y en la auditoría.
- Cada obra tiene **su moneda** (COP o USD, sin conversión) y **su idioma** para el cliente (es o en).
- La empresa 1 es **Trazo**: sus obras públicas, cifras y solicitudes son las del sitio `trazo.acevargroup.com`.

Todo esto lo hace cumplir la base (`database/02_trazo.sql`), no el panel. `database/tests/trazo.test.sql` lo comprueba (137 pruebas).

---

## Despliegue paso a paso

### A. Si ya tienes desplegada la versión anterior (tu caso)

Borra los datos de obras de prueba; **no** borra cuentas de usuario ni tu superadmin.

1. Supabase de Trazo → **SQL Editor**, cada archivo completo y en este orden:
   1. `database/migraciones/00_pasar_a_multiempresa.sql`
   2. `database/02_trazo.sql`
   3. `database/03_publico.sql`
2. Comprueba que quedaste como propietario de Trazo:
   ```sql
   select e.nombre, m.rol, u.email from obras.miembros_empresa m
   join obras.empresas e on e.id = m.empresa_id join auth.users u on u.id = m.user_id;
   ```
3. Sube el código a GitHub. Cloudflare recompila el sitio y la app solos.
4. Entra a la app: te pedirá el código de tu app autenticadora (o activarla si no la tienes).
5. **Plataforma** → pega de nuevo el *Deploy Hook* de Cloudflare (el anterior se borró con la migración).
6. Storage: los archivos de prueba en los buckets `obras` y `publico` quedan huérfanos. Bórralos desde Storage si quieres.

### B. Instalación desde cero

1. Proyecto de Supabase (región `East US` si vas a vender en EE. UU.; no se cambia después).
2. SQL Editor: `database/01_base.sql`.
3. **Integrations → Data API → Exposed schemas**: agrega `obras`. No actives el acceso automático a tablas nuevas.
4. Auth: **Confirm email** y **Secure email change** encendidos; Site URL `https://app.trazo.acevargroup.com`; Redirect URLs `https://app.trazo.acevargroup.com/**` y `https://trazo.acevargroup.com/**`; SMTP propio (Resend) para que lleguen los correos.
5. Crea tu cuenta en la app, confirma el correo y conviértete en superadmin **antes** de `02`:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'tu@correo.com';
   ```
6. SQL Editor: `database/02_trazo.sql` y `database/03_publico.sql`. Quedas como propietario de la empresa Trazo.

### Cloudflare Pages: dos proyectos desde este repositorio

| | Sitio (`trazo`) | App (`trazo-app`) |
|---|---|---|
| Framework preset | Astro | Vite |
| Root directory | *(vacío)* | `panel` |
| Build command / output | `npm run build` / `dist` | `npm run build` / `dist` |
| Variables | `.env.example` + `NODE_VERSION=20` | `panel/.env.example` + `NODE_VERSION=20` |
| Rutas de vigilancia | incluir `*`, excluir `panel/*` y `database/*` | incluir `panel/*` |
| Dominio | `trazo.acevargroup.com` | `app.trazo.acevargroup.com` |

### Vender Trazo a otra constructora

1. **Plataforma → Nueva empresa**: nombre, país (Colombia: pesos y español; EE. UU.: dólares e inglés) y correo del propietario.
2. Te muestra un enlace de un solo uso: envíalo al propietario. Crea su cuenta con ese correo, activa la verificación en dos pasos y queda dentro de su empresa.
3. Él invita a su equipo desde **Equipo** y a sus clientes desde **Clientes** o **Accesos** de cada obra. Tú no administras su gente ni ves sus datos.

### Invitaciones

Todo acceso (equipo o cliente) es un **enlace de un solo uso** que se muestra una vez, vence en 14 días y solo funciona con una cuenta del correo invitado. La base guarda solo su huella.

---

## Seguridad: qué está resuelto y qué falta

Resuelto: aislamiento por empresa con pruebas, verificación en dos pasos obligatoria para roles con dinero, pagos y costos inmutables con auditoría, precios ocultos al residente (también en la tabla, por permisos de columna), soporte solo con permiso del propietario, invitaciones de un solo uso, límites de archivos, anti-spam del formulario, encabezados de seguridad.

Pendiente:
- Interfaz en inglés (la base ya guarda el idioma de cada obra; llega con la vista "Mi obra" del cliente).
- Cobro de planes a las empresas (Stripe en EE. UU., Wompi en Colombia).
- La fecha "de hoy" de la base usa la hora de Colombia también para obras en EE. UU. (afecta solo el día por defecto de avances y cortes).
- Respaldos: el plan gratis no los guarda; con clientes pagando, pasa a Pro.

## Pruebas de la base (desarrolladores)

```bash
PG="psql -h HOST -p PUERTO -U postgres" STUB=database/tests/supabase_stub.sql database/tests/correr.sh
```

---

## 1. Guía rápida de Astro (para quien viene de React + Vite)

| En tu proyecto React | En Astro |
|---|---|
| `npm run dev` con Vite | `npm run dev` (Astro usa Vite por dentro) |
| `src/App.jsx` + router propio | **Cada archivo en `src/pages/` es una ruta.** `src/pages/servicios.astro` → `/servicios` |
| Componentes `.jsx` | Componentes `.astro` (HTML con expresiones `{ }`) |
| `className` | `class` (HTML normal) |
| Todo corre en el navegador | La parte de arriba (`---`) corre **al compilar**; el navegador recibe HTML ya armado |
| `useState` / `useEffect` | Etiqueta `<script>` dentro del componente (JavaScript normal en el navegador) |
| `import.meta.env.VITE_*` | `import.meta.env.PUBLIC_*` |

Anatomía de un archivo `.astro`:

```astro
---
// 1) Código que corre al compilar (como un componente que se ejecuta una sola vez).
import Base from '../layouts/Base.astro';
import { SERVICIOS } from '../data/servicios';
const titulo = 'Servicios';
---
<!-- 2) La plantilla: HTML con expresiones entre llaves -->
<Base titulo={titulo}>
  <h1>{titulo}</h1>
  <ul>{SERVICIOS.map((s) => <li>{s.t}</li>)}</ul>
</Base>

<script>
  // 3) Opcional: JavaScript que sí llega al navegador.
  console.log('hola');
</script>
```

`<slot />` dentro de un componente es el equivalente de `{children}` en React.

### Comandos

```bash
npm install        # la primera vez
npm run dev        # servidor local en http://localhost:4321 (se recarga al guardar)
npm run build      # genera el sitio final en dist/
npm run preview    # sirve dist/ para revisarlo antes de publicar
```

Necesitas **Node 18.20 o superior** (recomendado Node 20 o 22).

---

## 2. Dónde se cambia cada cosa (sin tocar el diseño)

Todo el contenido vive en `src/data/`:

| Archivo | Qué contiene |
|---|---|
| `sitio.ts` | Nombre, ciudades, menú, compromisos. Hay compromisos extra comentados (seguridad social, pagos por avance, garantía): actívalos solo si los cumples. También NIT y razón social. |
| `equipo.ts` | Camilo, José y los oficios. Escribe nombres completos, foto y matrícula profesional (si la pones, aparece el enlace para verificarla en el COPNIA). |
| `servicios.ts` | Servicios, los 5 pasos del método y las preguntas frecuentes. |
| `tarifas.ts` | **Valores de ejemplo** de mano de obra y rendimientos de materiales. Los usan la calculadora y la maqueta. |
| `proyectos.ts` | Proyectos. Cada uno crea su página en `/proyectos/<slug>`. |
| `maqueta.ts` | Medidas del apartamento de ejemplo del plano interactivo. |

El diseño está en `src/styles/global.css` (colores y tipografía arriba, en `:root`).

### Agregar un proyecto real

1. Crea la carpeta `public/img/proyectos/<slug>/` y pon las fotos (`antes.jpg`, `despues.jpg`, etc.).
   Expórtalas a máximo **1600 px de ancho** y en calidad 75–80 % para que carguen rápido.
   Para el comparador, toma el antes y el después **desde el mismo punto y con el mismo encuadre**.
2. En `src/data/proyectos.ts` copia un bloque, cambia los textos y las rutas y quita `ejemplo: true`.
3. Si tienes los números, llena `presupuesto: { presupuestado, ejecutado }`: el sitio muestra la diferencia.
   Es una de las pruebas de seriedad más fuertes que puedes mostrar.
4. Borra los proyectos de ejemplo cuando tengas los reales.

### Fotos del equipo

Pon `public/img/equipo/camilo.jpg` (proporción 4:5, mínimo 400 × 500 px) y en `equipo.ts`: `foto: '/img/equipo/camilo.jpg'`.

---

## 3. El recorrido en video y en 3D

Cada proyecto puede tener `video` (ya disponible) y `splat` (3D). El visor 3D **solo se descarga cuando el visitante pulsa
"Recorrer en 3D"**, así que no hace lenta la página.

### Video (lo puedes usar hoy)

1. Comprime el video a 1080p o 720p, H.264, sin audio si no aporta (con HandBrake: preset "Fast 1080p30").
   Intenta que pese menos de 20 MB.
2. Súbelo a `public/video/` o, mejor, a Supabase Storage o Cloudflare R2, y copia la URL en `video:`.
3. Opcional: una imagen de portada en `poster:`.

### 3D con Gaussian Splatting (sin LiDAR ni cámara 360)

Se genera a partir de un video normal de celular:

1. **Graba de nuevo el apartamento si puedes**, porque el video de recorrido normal casi nunca sirve: camina **muy despacio**,
   sin girar bruscamente, recorriendo cada espacio en círculo y a dos alturas (pecho y por encima de la cabeza),
   con buena luz, todas las luces encendidas y sin gente moviéndose. Entre 1 y 3 minutos por espacio.
2. Sube el video a **Polycam** (versión web, opción de subir medios → Gaussian Splat) o a **KIRI Engine** (Android, iPhone y web).
   Ambos tienen plan gratuito con límites. Revisa los límites vigentes.
3. Recorta el resultado (paredes exteriores, ruido) en la misma app o en **SuperSplat** (editor web gratuito de PlayCanvas)
   y exporta en **.ply**. Si puedes convertirlo a `.ksplat` o `.splat`, pesa menos y carga de forma progresiva.
4. Sube el archivo a Supabase Storage o Cloudflare R2 (pesan decenas de MB: no lo pongas en `public/`)
   y copia la URL pública en `splat:` del proyecto.
5. Si el modelo aparece de lado o lejos, ajusta `camara: { posicion: [x, y, z], mirar: [x, y, z], arriba: [0, -1, 0] }`.
   Prueba primero con `arriba: [0, 1, 0]` si sale al revés.

> Consejo: un splat de un solo espacio bien capturado (por ejemplo la sala con cocina) impresiona más
> que un apartamento entero capturado a la carrera.

---

## 5. Estructura

```
src/
  data/        contenido editable (textos, equipo, tarifas, proyectos)
  layouts/     Base.astro: <head>, SEO, cabecera, pie
  components/  piezas del sitio (plano del inicio, maqueta, calculadora, recorrido...)
  scripts/     JavaScript del navegador (cada uno se activa solo si su elemento existe)
  pages/       una ruta por archivo; proyectos/[slug].astro genera una página por proyecto
  styles/      global.css: todo el sistema visual
public/        archivos tal cual: favicon, imagen para compartir (og.png), fotos
panel/         panel de obra (React + Vite): equipo, residentes y clientes
database/      SQL de Supabase (en orden: 01, 02, 03, 04) y pruebas
```

## Pendientes recomendados

- Fotos reales del equipo y de las obras; testimonios con nombre y reseñas de Google Business.
- Matrícula profesional, NIT y razón social visibles.
- Revisar con un abogado la política de datos (`src/pages/privacidad.astro`).
