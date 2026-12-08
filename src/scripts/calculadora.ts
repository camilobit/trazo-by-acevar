// Calculadora de mano de obra y materiales (valores de ejemplo).
import { pesos, num2 } from '../data/formato';
import type { Actividad } from '../data/tarifas';

document.querySelectorAll<HTMLElement>('[data-calc]').forEach((raiz) => {
  const acts: Actividad[] = JSON.parse(raiz.dataset.actividades || '[]');
  const form = raiz.querySelector<HTMLFormElement>('[data-calc-form]')!;
  const sel = form.querySelector<HTMLSelectElement>('select')!;
  const inp = form.querySelector<HTMLInputElement>('input')!;
  const $ = (s: string) => raiz.querySelector<HTMLElement>(s)!;
  const enviar = raiz.querySelector<HTMLAnchorElement>('[data-calc-enviar]')!;

  const calcular = () => {
    const a = acts.find((x) => x.id === sel.value) ?? acts[0];
    const cant = Math.max(0, Number(String(inp.value).replace(',', '.')) || 0);
    const total = cant * a.valor;
    $('[data-unidad]').textContent = a.unidad;
    $('[data-valor]').textContent = pesos(a.valor);
    $('[data-total]').textContent = pesos(total);
    $('[data-op]').textContent = `${num2(cant)} ${a.unidad} × ${pesos(a.valor)}`;
    const mats = a.materiales.length
      ? a.materiales.map((m) => {
          const v = m.por ? `${m.redondear ? Math.ceil(cant * m.por) : num2(cant * m.por)} ${m.unidad}` : m.unidad;
          return `<li><span>${m.nombre}</span><span>${v}</span></li>`;
        }).join('')
      : '<li><span>Esta actividad no requiere una lista de materiales estándar; la definimos en la visita.</span><span></span></li>';
    $('[data-materiales]').innerHTML = mats;
    const resumen = `${a.nombre}: ${num2(cant)} ${a.unidad}`;
    enviar.href = `/contacto?calculo=${encodeURIComponent(resumen)}`;
  };

  form.addEventListener('input', calcular);
  form.addEventListener('submit', (e) => e.preventDefault());
  calcular();
});
