# Trazo by ACEVAR

Obra clara, metro a metro. Dos aplicaciones en un mismo repositorio, con **su propia base de datos en Supabase** (no comparte nada con ACEVAR GROUP salvo el dominio):

| Parte | Carpeta | Dirección | Qué es |
|---|---|---|---|
| Sitio público | raíz (Astro) | `trazo.acevargroup.com` | Servicios, cómo cobramos, proyectos, formulario de visita técnica |
| Panel | `panel/` (React + Vite) | `app.trazo.acevargroup.com` | Presupuesto, avances, cortes, pagos, costos, bitácora y fotos. El cliente entra a ver su obra |

Hosting: **Cloudflare Pages** (gratis). Base de datos y autenticación: **Supabase** (gratis al empezar). No necesita un servidor aparte: lo que corre en el servidor vive en la base (funciones y permisos por fila).

> Plan gratis de Supabase: máximo **2 proyectos activos por cuenta** (ACEVAR GROUP + Trazo ya son 2), se **pausa tras 7 días sin uso** y no guarda respaldos descargables. Con clientes pagando, pasa Trazo a Pro (USD 25/mes).

---

## Despliegue paso a paso

### 1. Supabase (proyecto nuevo, solo para Trazo)

1. Crea el proyecto. Región: `East US (North Virginia)` si vas a vender en Estados Unidos; `South America (São Paulo)` si por ahora es solo Colombia. **La región no se cambia después.**
2. **SQL Editor**: ejecuta, en este orden, cada archivo completo de `database/`:
   `01_base.sql` → `02_obras.sql` → `03_seguridad.sql` → `04_publico.sql`.
3. **Settings → API → Exposed schemas**: agrega `obras` y guarda.
4. **Authentication → Sign In / Providers → Email**: encendidos **Confirm email** y **Secure email change**.
5. **Authentication → URL Configuration**:
   - Site URL: `https://app.trazo.acevargroup.com`
   - Redirect URLs: `https://app.trazo.acevargroup.com/**` y `https://trazo.acevargroup.com/**`
6. Copia de **Settings → API** la *Project URL* y la llave **anon / publishable**. La llave *service_role / secret* nunca va en el frontend ni en el repositorio.

### 2. Cloudflare Pages: dos proyectos desde este repositorio

En Cloudflare → **Workers & Pages → Create → Pages → Connect to Git**, elige el repositorio y crea **dos** proyectos:

| | Sitio (`trazo`) | Panel (`trazo-app`) |
|---|---|---|
| Framework preset | Astro | Vite (o *None*) |
| Root directory | *(vacío)* | `panel` |
| Build command | `npm run build` | `npm run build` |
| Build output | `dist` | `dist` |
| Variables | las de `.env.example` + `NODE_VERSION=20` | las de `panel/.env.example` + `NODE_VERSION=20` |
| Dominio (Custom domains) | `trazo.acevargroup.com` | `app.trazo.acevargroup.com` |

Como el dominio `acevargroup.com` está en la misma cuenta de Cloudflare, al agregar el *custom domain* Cloudflare crea el registro DNS y el certificado solo.

Los encabezados de seguridad viajan en `public/_headers` (sitio) y `panel/public/_headers` (panel). El panel es una SPA: Cloudflare Pages sirve `index.html` en cualquier ruta porque el proyecto no tiene `404.html`.

### 3. Primer administrador

1. Entra a `app.trazo.acevargroup.com` → **Crear cuenta** con tu correo → confirma el correo.
2. Supabase → SQL Editor, con tu correo:
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'tu@correo.com';
   ```
3. Vuelve a entrar al panel: verás el tablero de obras.

### 4. Publicar proyectos en el sitio

El sitio se compila con los proyectos marcados como públicos. Para que el panel pueda pedir una compilación nueva:

1. Cloudflare → proyecto **trazo** (el sitio) → *Settings → Builds → Deploy hooks* → crea uno.
2. Panel → **Ajustes** → pega la dirección (`https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/...`).
3. En cada obra: **Sitio web** → "Mostrar en el sitio" → **Publicar en el sitio**. Tarda 1 o 2 minutos.

### 5. Invitar a clientes y residentes

En una obra → **Accesos** → *Crear enlace de invitación*. El enlace se muestra **una sola vez**: envíalo por WhatsApp a esa persona. Funciona una vez, solo con una cuenta de ese correo, y vence en 14 días.

---

## Seguridad: qué está resuelto y qué falta

Resuelto: permisos por fila en todas las tablas, invitaciones por enlace de un solo uso, límites de archivos (50 MB; sin HTML ni SVG), residentes que no borran evidencia ajena, límite anti-spam del formulario, encabezados de seguridad (CSP, HSTS) y cifras públicas sin datos personales.

Pendiente para la versión multiempresa de Trazo (antes de venderlo a otras constructoras):
- Pagos y costos de obra con historial inmutable (hoy se pueden editar).
- Verificación en dos pasos obligatoria para administradores.
- El residente todavía ve los precios unitarios del presupuesto.
- Aislamiento por empresa con pruebas automáticas, moneda y unidades por obra, inglés/español.

## Pruebas de la base (desarrolladores)

En un Postgres con un sustituto del esquema `auth` de Supabase: `01_base.sql`, `02_obras.sql`, `tests/obras.test.sql` (74 comprobaciones), luego `03_seguridad.sql`, `04_publico.sql` y `tests/seguridad.test.sql` (25).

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
