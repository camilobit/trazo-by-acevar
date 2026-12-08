// ─────────────────────────────────────────────────────────────
// MAQUETA INTERACTIVA: plano de un apartamento de ejemplo de 64 m².
// Cada espacio calcula sus cantidades a partir de sus medidas,
// y la mano de obra usa las tarifas de EJEMPLO de tarifas.ts.
// Medidas en metros. x, y = esquina superior izquierda en el plano.
// ─────────────────────────────────────────────────────────────
import { ACTIVIDADES } from './tarifas';

const ALTURA = 2.4; // altura libre de muros
const VANOS = 0.85; // descuenta ~15 % por puertas y ventanas

type Espacio = {
  id: string;
  nombre: string;
  x: number; y: number; w: number; h: number;
  tipo: 'social' | 'cocina' | 'bano' | 'alcoba' | 'circulacion';
  puntos: number;
};

const ESPACIOS: Espacio[] = [
  { id: 'sala', nombre: 'Sala comedor', x: 0, y: 0, w: 5.4, h: 3.6, tipo: 'social', puntos: 6 },
  { id: 'cocina', nombre: 'Cocina y ropas', x: 5.4, y: 0, w: 2.6, h: 3.6, tipo: 'cocina', puntos: 5 },
  { id: 'bano', nombre: 'Baño', x: 8.0, y: 0, w: 2.0, h: 2.4, tipo: 'bano', puntos: 2 },
  { id: 'hall', nombre: 'Hall', x: 8.0, y: 2.4, w: 2.0, h: 1.2, tipo: 'circulacion', puntos: 1 },
  { id: 'principal', nombre: 'Habitación principal', x: 0, y: 3.6, w: 4.0, h: 2.8, tipo: 'alcoba', puntos: 4 },
  { id: 'hab2', nombre: 'Habitación 2', x: 4.0, y: 3.6, w: 3.2, h: 2.8, tipo: 'alcoba', puntos: 3 },
  { id: 'estudio', nombre: 'Estudio', x: 7.2, y: 3.6, w: 2.8, h: 2.8, tipo: 'alcoba', puntos: 3 },
];

const r2 = (n: number) => Math.round(n * 100) / 100;
const precio = (id: string) => ACTIVIDADES.find((a) => a.id === id)!;

export type Linea = { id: string; nombre: string; unidad: string; cantidad: number; valor: number; total: number };

function lineas(e: Espacio): Linea[] {
  const area = e.w * e.h;
  const perim = 2 * (e.w + e.h);
  const items: [string, number][] = [['piso-ceramica', area]];

  if (e.tipo === 'bano') {
    items.push(['pared-ceramica', perim * 2.1 * VANOS]);
    items.push(['pintura', perim * (ALTURA - 2.1) * VANOS + area]); // franja superior + techo
    items.push(['sanitario', 3]);
  } else if (e.tipo === 'cocina') {
    items.push(['pared-ceramica', 3.0 * 0.6]); // salpicadero sobre el mesón
    items.push(['estuco', perim * ALTURA * VANOS - 1.8]);
    items.push(['pintura', perim * ALTURA * VANOS - 1.8 + area]);
  } else {
    items.push(['estuco', perim * ALTURA * VANOS]);
    items.push(['pintura', perim * ALTURA * VANOS + area]);
    items.push(['guardaescoba', perim * 0.9]);
  }
  items.push(['punto-electrico', e.puntos]);

  return items.map(([id, cant]) => {
    const a = precio(id);
    const cantidad = a.unidad === 'und' ? cant : r2(cant);
    return { id, nombre: a.nombre, unidad: a.unidad, cantidad, valor: a.valor, total: Math.round(cantidad * a.valor) };
  });
}

export const MAQUETA = {
  ancho: 10,
  alto: 6.4,
  altura: ALTURA,
  espacios: ESPACIOS.map((e) => ({ ...e, area: r2(e.w * e.h), lineas: lineas(e) })),
};

export type EspacioCalculado = (typeof MAQUETA.espacios)[number];
