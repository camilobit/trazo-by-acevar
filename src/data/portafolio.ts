// ─────────────────────────────────────────────────────────────
// PORTAFOLIO: proyectos publicados desde el panel de obra.
// Al compilar el sitio (npm run build o el botón "Publicar" del panel),
// se leen de Supabase los proyectos marcados como públicos.
// Si no hay ninguno, o Supabase no está configurado, se usan los de
// ejemplo de proyectos.ts. Un fallo de conexión NO rompe la compilación.
// ─────────────────────────────────────────────────────────────
import { PROYECTOS, type Proyecto } from './proyectos';

const URL = (import.meta.env.PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const KEY = (import.meta.env.PUBLIC_SUPABASE_ANON_KEY || '').trim();

type MedioRemoto = { tipo: string; etiqueta: string; ruta: string | null; url: string | null; titulo: string | null };
type ProyectoRemoto = {
  slug: string; titulo: string; ciudad: string; tipo: string; area: number | null; duracion: string | null;
  resumen: string; alcance: string[]; destacado: boolean; camara: Proyecto['camara'] | null;
  testimonio: { texto: string; autor: string } | null;
  presupuesto: { presupuestado: number; ejecutado: number } | null;
  medios: MedioRemoto[];
};

const publica = (ruta: string) => `${URL}/storage/v1/object/public/publico/${ruta.split('/').map(encodeURIComponent).join('/')}`;
const enlace = (m: MedioRemoto) => m.url || (m.ruta ? publica(m.ruta) : '');

function convertir(r: ProyectoRemoto): Proyecto {
  const fotos = r.medios.filter((m) => m.tipo === 'foto');
  const una = (etq: string) => fotos.find((m) => m.etiqueta === etq);
  const antes = una('antes'), despues = una('despues');
  const portada = una('portada') || despues || fotos[0];
  const video = r.medios.find((m) => m.tipo === 'video');
  const splat = r.medios.find((m) => m.tipo === 'splat');
  return {
    slug: r.slug,
    titulo: r.titulo,
    ciudad: r.ciudad,
    tipo: r.tipo,
    area: r.area ?? undefined,
    duracion: r.duracion ?? undefined,
    resumen: r.resumen,
    alcance: r.alcance || [],
    antes: antes ? enlace(antes) : undefined,
    despues: despues ? enlace(despues) : undefined,
    portada: portada ? enlace(portada) : undefined,
    galeria: fotos.filter((m) => m.etiqueta === 'general').map((m) => ({ src: enlace(m), alt: m.titulo || r.titulo })),
    video: video ? enlace(video) : undefined,
    poster: portada ? enlace(portada) : undefined,
    splat: splat ? enlace(splat) : undefined,
    camara: r.camara ?? undefined,
    presupuesto: r.presupuesto && r.presupuesto.presupuestado > 0 ? r.presupuesto : undefined,
    testimonio: r.testimonio ?? undefined,
    destacado: r.destacado,
  };
}

let cache: Promise<Proyecto[]> | null = null;

export function obtenerProyectos(): Promise<Proyecto[]> {
  if (!cache) cache = cargar();
  return cache;
}

async function cargar(): Promise<Proyecto[]> {
  if (!URL || !KEY) return PROYECTOS;
  try {
    const r = await fetch(`${URL}/rest/v1/rpc/portafolio`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'Content-Profile': 'obras', 'Accept-Profile': 'obras' },
      body: '{}',
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const datos = (await r.json()) as ProyectoRemoto[];
    if (!Array.isArray(datos) || datos.length === 0) return PROYECTOS;
    return datos.map(convertir);
  } catch (e) {
    console.warn('[portafolio] No se pudo leer el portafolio de Supabase; se usan los proyectos de ejemplo.', e);
    return PROYECTOS;
  }
}
