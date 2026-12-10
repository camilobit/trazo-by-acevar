const fPesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const fNum = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const fFecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fFechaCorta = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const pesos = (n) => (n === null || n === undefined ? '—' : fPesos.format(Math.round(Number(n))).replace(/\s/g, ''));
export const num = (n) => (n === null || n === undefined ? '—' : fNum.format(Number(n)));
export const pct = (n) => (n === null || n === undefined ? '—' : `${fNum.format(Number(n))} %`);
export const fecha = (d) => (d ? fFecha.format(new Date(String(d).slice(0, 10) + 'T00:00:00Z')) : '—');
export const fechaCorta = (d) => (d ? fFechaCorta.format(new Date(String(d).slice(0, 10) + 'T00:00:00Z')) : '—');

// Fecha de hoy en Colombia (YYYY-MM-DD), igual que public.hoy() en la base.
export function hoyISO() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return p;
}

// Convierte "1.234.567,50", "1234567.5", "$ 10.000" o "10000" en número.
export function leerNumero(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[$\s]/g, '').trim();
  if (!s) return NaN;
  const coma = s.lastIndexOf(','), punto = s.lastIndexOf('.');
  if (coma > -1 && punto > -1) {
    s = coma > punto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (coma > -1) {
    const dec = s.length - coma - 1;
    s = (s.split(',').length > 2 || dec === 3) ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (punto > -1) {
    const dec = s.length - punto - 1;
    if (s.split('.').length > 2 || dec === 3) s = s.replace(/\./g, '');
  }
  return Number(s);
}

export const ESTADOS = {
  cotizacion: 'En cotización',
  ejecucion: 'En ejecución',
  suspendida: 'Suspendida',
  terminada: 'Terminada',
};
export const MODALIDADES = { mano_obra: 'Solo mano de obra', obra_completa: 'Obra completa' };
export const CATEGORIAS = {
  mano_obra: 'Mano de obra', materiales: 'Materiales', equipos: 'Equipos y herramienta',
  transporte: 'Transporte', administrativo: 'Administrativo', otros: 'Otros',
};
export const ESTADOS_CORTE = { borrador: 'Borrador', aprobado: 'Aprobado', pagado: 'Pagado' };
export const ESTADOS_SOLICITUD = {
  nueva: 'Nueva', contactada: 'Contactada', visita: 'Visita agendada', cotizada: 'Cotizada', ganada: 'Ganada', perdida: 'Perdida',
};

export function slugify(t) {
  return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
