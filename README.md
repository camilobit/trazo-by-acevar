# Ingeniería ACEVAR

Sitio de la línea de infraestructura de **ACEVAR GROUP**: consultoría, presupuesto y ejecución de obra.
Hecho con **Astro**: genera páginas HTML estáticas (rápidas y buenas para Google) y solo envía JavaScript
donde hay interacción (maqueta, calculadora, comparador antes/después, formulario y visor 3D).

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

## 4. Publicar en Vercel

1. Sube esta carpeta a un repositorio nuevo en GitHub.
2. En Vercel → *Add New Project* → elige el repositorio. Vercel detecta **Astro** solo.
3. En *Environment Variables* agrega las de `.env.example` (`PUBLIC_WHATSAPP`, `PUBLIC_EMAIL`, etc.).
4. *Deploy*. Cuando tengas dominio, agrégalo en *Settings → Domains* y cambia `site` en `astro.config.mjs`
   (también la línea `Sitemap:` de `public/robots.txt`).

Sugerencia de dominio: `ingenieria.acevargroup.com` (subdominio del grupo, gratis si ya tienes `acevargroup.com`).

### Guardar las solicitudes en Supabase (opcional)

Sin Supabase, el formulario abre WhatsApp con el mensaje armado. Para guardarlas:

1. En Supabase → SQL Editor ejecuta `database/001_solicitudes.sql`.
2. Agrega `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_ANON_KEY` en Vercel y vuelve a desplegar.
3. Las verás en *Table Editor → solicitudes*. La llave pública solo puede **crear** solicitudes, no leerlas.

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
database/      SQL de Supabase
```

## 6. Pendientes recomendados (fase 2)

- Portal del cliente: que cada cliente entre y vea el avance, la bitácora con fotos, las cantidades ejecutadas y los pagos.
- Fotos reales del equipo y de las obras; testimonios con nombre y reseñas de Google Business.
- Matrícula profesional, NIT y razón social visibles.
- Revisar con un abogado la política de datos (`src/pages/privacidad.astro`).
