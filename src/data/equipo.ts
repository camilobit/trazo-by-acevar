// ─────────────────────────────────────────────────────────────
// EQUIPO
// Para agregar una persona, copia un bloque { ... } y cámbialo.
// foto: pon la imagen en /public/img/equipo/ y escribe la ruta,
//       por ejemplo '/img/equipo/camilo.jpg'. Si la dejas vacía,
//       se muestran las iniciales.
// matricula: número de matrícula profesional (COPNIA). Si existe,
//       se muestra con un enlace para verificarla.
// ─────────────────────────────────────────────────────────────

export type Persona = {
  nombre: string;
  rol: string;
  descripcion: string;
  foto?: string;
  matricula?: string;
  ciudades?: string[];
};

export const EQUIPO: Persona[] = [
  {
    nombre: 'Camilo', // ← escribe tu nombre completo
    rol: 'Ingeniero, director de obra y presupuestos',
    descripcion:
      'Hace la visita técnica, el metraje y el presupuesto. Lleva el control de cantidades y costos durante toda la obra y responde por ella ante el cliente.',
    foto: '',
    matricula: '',
  },
  {
    nombre: 'José', // ← escribe el nombre completo
    rol: 'Maestro de obra',
    descripcion:
      'Organiza las cuadrillas, asegura la calidad de cada acabado y está en la obra todos los días. Cuando algo no cuadra con lo medido, lo reporta antes de hacerlo.',
    foto: '',
  },
];

// Oficios que se suman según la obra y la ciudad.
export const OFICIOS = ['Carpintería', 'Electricidad', 'Plomería', 'Drywall', 'Pintura', 'Enchapes'];
