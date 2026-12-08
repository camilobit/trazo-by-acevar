// ─────────────────────────────────────────────────────────────
// TARIFAS DE EJEMPLO
// IMPORTANTE: son valores ILUSTRATIVOS para que la gente entienda
// cómo se calcula la mano de obra. No son precios de venta.
// La calculadora y la maqueta usan esta tabla.
//
// materiales: cantidad de referencia por cada unidad de la actividad.
//   por: cuánto material va por cada m² (o unidad) ejecutado.
//   Son aproximaciones de obra; el metraje en sitio manda.
// ─────────────────────────────────────────────────────────────

export type Material = { nombre: string; unidad: string; por: number; redondear?: boolean };
export type Actividad = {
  id: string;
  nombre: string;
  unidad: 'm²' | 'm' | 'und';
  valor: number; // valor de EJEMPLO de mano de obra por unidad, en pesos
  materiales: Material[];
};

export const ACTIVIDADES: Actividad[] = [
  {
    id: 'piso-ceramica', nombre: 'Enchape de piso en cerámica o porcelanato', unidad: 'm²', valor: 10000,
    materiales: [
      { nombre: 'Baldosa (incluye 10 % de desperdicio)', unidad: 'm²', por: 1.1 },
      { nombre: 'Pegante (bulto de 25 kg)', unidad: 'bultos', por: 0.25, redondear: true },
      { nombre: 'Boquilla', unidad: 'kg', por: 0.3, redondear: true },
    ],
  },
  {
    id: 'pared-ceramica', nombre: 'Enchape de pared (baños y cocinas)', unidad: 'm²', valor: 14000,
    materiales: [
      { nombre: 'Cerámica (incluye 10 % de desperdicio)', unidad: 'm²', por: 1.1 },
      { nombre: 'Pegante (bulto de 25 kg)', unidad: 'bultos', por: 0.25, redondear: true },
      { nombre: 'Boquilla', unidad: 'kg', por: 0.3, redondear: true },
    ],
  },
  {
    id: 'pintura', nombre: 'Pintura de muros a dos manos', unidad: 'm²', valor: 4000,
    materiales: [
      { nombre: 'Pintura tipo 1 (galón)', unidad: 'galones', por: 0.05, redondear: true },
    ],
  },
  {
    id: 'estuco', nombre: 'Estuco y lijado de muros', unidad: 'm²', valor: 6000,
    materiales: [
      { nombre: 'Estuco', unidad: 'kg', por: 1, redondear: true },
    ],
  },
  {
    id: 'drywall-muro', nombre: 'Muro en drywall', unidad: 'm²', valor: 25000,
    materiales: [
      { nombre: 'Lámina de 1,22 × 2,44 m (dos caras, 10 % desperdicio)', unidad: 'láminas', por: 0.74, redondear: true },
      { nombre: 'Perfilería y tornillería', unidad: 'según diseño', por: 0 },
    ],
  },
  {
    id: 'drywall-cielo', nombre: 'Cielo raso en drywall', unidad: 'm²', valor: 28000,
    materiales: [
      { nombre: 'Lámina de 1,22 × 2,44 m (10 % desperdicio)', unidad: 'láminas', por: 0.37, redondear: true },
      { nombre: 'Perfilería y tornillería', unidad: 'según diseño', por: 0 },
    ],
  },
  {
    id: 'mamposteria', nombre: 'Muro en bloque', unidad: 'm²', valor: 30000,
    materiales: [
      { nombre: 'Bloque #5 (incluye 5 % de desperdicio)', unidad: 'unidades', por: 13.1, redondear: true },
      { nombre: 'Mortero de pega (bulto de cemento de 50 kg)', unidad: 'bultos', por: 0.2, redondear: true },
    ],
  },
  {
    id: 'demolicion', nombre: 'Retiro de enchape existente', unidad: 'm²', valor: 7000,
    materiales: [],
  },
  {
    id: 'guardaescoba', nombre: 'Instalación de guardaescoba', unidad: 'm', valor: 3500,
    materiales: [
      { nombre: 'Guardaescoba (10 % desperdicio)', unidad: 'm', por: 1.1 },
    ],
  },
  {
    id: 'punto-electrico', nombre: 'Punto eléctrico (toma o interruptor)', unidad: 'und', valor: 35000,
    materiales: [],
  },
  {
    id: 'sanitario', nombre: 'Instalación de aparato sanitario', unidad: 'und', valor: 60000,
    materiales: [],
  },
];

// El ejemplo principal del sitio (hero y "Cómo cobramos").
export const EJEMPLO = { actividad: 'piso-ceramica', cantidad: 60, largo: 8.0, ancho: 7.5 };
