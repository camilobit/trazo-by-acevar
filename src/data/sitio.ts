// ─────────────────────────────────────────────────────────────
// DATOS GENERALES DEL SITIO
// Cambia aquí el nombre, las ciudades y los textos principales.
// ─────────────────────────────────────────────────────────────

const env = import.meta.env;

export const SITIO = {
  nombre: 'Trazo by ACEVAR',
  corto: 'Trazo',
  firma: 'by ACEVAR',
  matriz: 'ACEVAR GROUP',
  // Plataforma donde cada cliente ve su obra (panel). Vacío: no se muestra el enlace.
  urlApp: (env.PUBLIC_URL_APP || '').trim(),
  urlMatriz: (env.PUBLIC_URL_GROUP || 'https://acevargroup.com').trim(),
  descripcion:
    'Consultoría, presupuesto y ejecución de obra en Bogotá, Cajicá, Villavicencio e Ibagué. Medimos antes de cobrar: pagas por la cantidad real, con cada valor a la vista.',
  whatsapp: (env.PUBLIC_WHATSAPP || '').trim(),
  email: (env.PUBLIC_EMAIL || '').trim(),
  // Escríbelos cuando los tengas; si están vacíos, no se muestran.
  nit: '',
  razonSocial: '',
};

export const CIUDADES = ['Bogotá', 'Cajicá', 'Villavicencio', 'Ibagué'];

export const NAV = [
  { href: '/servicios', texto: 'Servicios' },
  { href: '/como-cobramos', texto: 'Cómo cobramos' },
  { href: '/proyectos', texto: 'Proyectos' },
  { href: '/nosotros', texto: 'Nosotros' },
];

// Enlace de WhatsApp con mensaje armado.
export function enlaceWhatsapp(mensaje = 'Hola, quiero agendar una visita técnica.') {
  if (!SITIO.whatsapp) return '/contacto';
  return `https://wa.me/${SITIO.whatsapp}?text=${encodeURIComponent(mensaje)}`;
}

// Lo que prometemos. Son los principios que ya manejas.
export const COMPROMISOS = [
  {
    t: 'Cobramos la cantidad real',
    d: 'Si se enchapan 60 m², se cobran 60 m². Medimos en sitio y el metraje queda por escrito antes de empezar.',
  },
  {
    t: 'Cada valor a la vista',
    d: 'El presupuesto muestra actividad, unidad, cantidad y valor unitario. No hay rubros de "imprevistos" sin explicar.',
  },
  {
    t: 'Tú decides quién compra los materiales',
    d: 'Puedes contratar solo la mano de obra y comprar tú los materiales con la lista exacta que te entregamos.',
  },
  {
    t: 'Cumplimos lo que firmamos',
    d: 'Cronograma acordado, avances informados y la obra terminada como quedó en el presupuesto.',
  },
];

// Compromisos adicionales que generan mucha confianza.
// Actívalos (descomenta) SOLO si los cumples hoy.
export const COMPROMISOS_EXTRA: { t: string; d: string }[] = [
  // { t: 'Personal con seguridad social', d: 'Todo el equipo en obra tiene EPS, pensión y ARL al día.' },
  // { t: 'Pagos por avance', d: 'Pagas cortes de obra según lo ejecutado y medido, no anticipos grandes.' },
  // { t: 'Garantía por escrito', d: 'Cada trabajo tiene garantía postventa documentada en el contrato.' },
];
