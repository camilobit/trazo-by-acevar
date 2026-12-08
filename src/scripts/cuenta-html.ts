// Genera en el navegador la misma tabla que TablaCuenta.astro.
import { pesos, cantidad } from '../data/formato';
import type { Linea } from '../data/maqueta';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function tablaHTML(lineas: Linea[]) {
  const total = lineas.reduce((s, l) => s + l.total, 0);
  const filas = lineas
    .map((l) => `<tr><td>${esc(l.nombre)}</td><td class="n">${cantidad(l.cantidad, l.unidad)} ${esc(l.unidad)}</td><td class="n">${pesos(l.valor)}</td><td class="n">${pesos(l.total)}</td></tr>`)
    .join('');
  return `<div class="cuenta-scroll"><table class="cuenta"><thead><tr><th scope="col">Actividad</th><th scope="col" class="n">Cantidad</th><th scope="col" class="n">Valor unitario</th><th scope="col" class="n">Total</th></tr></thead><tbody>${filas}</tbody><tfoot><tr><td colspan="3">Total mano de obra</td><td class="n">${pesos(total)}</td></tr></tfoot></table></div>`;
}
