// ─────────────────────────────────────────────────────────────
// PROYECTOS
// PROYECTOS DE EJEMPLO. Cuando publiques proyectos desde el panel de obra
// (pestaña "Sitio web"), el sitio usa esos y deja de mostrar estos.
// Cada proyecto genera su propia página en /proyectos/<slug>.
//
// Cómo agregar uno real:
// 1. Pon las fotos en /public/img/proyectos/<slug>/ (ej. antes.jpg, despues.jpg).
//    Exporta las fotos a 1600 px de ancho como máximo para que carguen rápido.
// 2. Copia un bloque de abajo, cambia los textos y las rutas.
// 3. Pon `ejemplo: false` (o borra la línea). Mientras sea `true`,
//    la página muestra la etiqueta "Proyecto de ejemplo".
//
// video: ruta o URL de un .mp4 del recorrido (ver la guía en el README).
// splat: URL del archivo 3D (.ksplat / .splat / .ply) cuando lo generes.
//        Si existe, se muestra el botón "Recorrer en 3D".
// presupuesto: si lo llenas, se muestra la diferencia entre lo
//        presupuestado y lo ejecutado (es una prueba fuerte de seriedad).
// ─────────────────────────────────────────────────────────────

export type Proyecto = {
  slug: string;
  titulo: string;
  ciudad: string;
  tipo: string;
  area?: number;
  duracion?: string;
  resumen: string;
  alcance: string[];
  antes?: string;
  despues?: string;
  portada?: string;
  galeria?: { src: string; alt: string }[];
  video?: string;
  poster?: string;
  splat?: string;
  // Posición inicial de la cámara del visor 3D (ajústala si el modelo aparece de lado).
  camara?: { posicion: number[]; mirar: number[]; arriba?: number[] };
  presupuesto?: { presupuestado: number; ejecutado: number };
  testimonio?: { texto: string; autor: string };
  destacado?: boolean;
  ejemplo?: boolean;
};

export const PROYECTOS: Proyecto[] = [
  {
    slug: 'remodelacion-apartamento-bogota',
    titulo: 'Remodelación de apartamento',
    ciudad: 'Bogotá',
    tipo: 'Remodelación integral',
    area: 64,
    duracion: '6 semanas',
    resumen:
      'Cambio de pisos, enchape de baño y cocina, estuco y pintura general. El cliente compró los materiales con nuestra lista de cantidades.',
    alcance: ['Enchape de piso', 'Baño completo', 'Salpicadero de cocina', 'Estuco y pintura', 'Puntos eléctricos'],
    antes: '/img/proyectos/ejemplo-antes.svg',
    despues: '/img/proyectos/ejemplo-despues.svg',
    video: '',
    splat: '',
    destacado: true,
    ejemplo: true,
  },
  {
    slug: 'bano-cajica',
    titulo: 'Baño principal',
    ciudad: 'Cajicá',
    tipo: 'Remodelación de baño',
    resumen: 'Retiro de enchape antiguo, nuevo enchape de piso y muros, cambio de sanitario y lavamanos.',
    alcance: ['Retiro de enchape', 'Enchape de piso y pared', 'Aparatos sanitarios'],
    antes: '/img/proyectos/ejemplo-antes.svg',
    despues: '/img/proyectos/ejemplo-despues.svg',
    ejemplo: true,
  },
  {
    slug: 'local-villavicencio',
    titulo: 'Adecuación de local comercial',
    ciudad: 'Villavicencio',
    tipo: 'Adecuación',
    resumen: 'Muros y cielo raso en drywall, pisos y pintura para abrir el local en el plazo acordado.',
    alcance: ['Drywall', 'Cielo raso', 'Piso', 'Pintura'],
    antes: '/img/proyectos/ejemplo-antes.svg',
    despues: '/img/proyectos/ejemplo-despues.svg',
    ejemplo: true,
  },
];
