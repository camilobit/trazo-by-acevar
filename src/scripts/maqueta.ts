// Plano interactivo: elegir un espacio actualiza el panel de cantidades.
import { tablaHTML } from './cuenta-html';
import { num2 } from '../data/formato';
import type { EspacioCalculado, Linea } from '../data/maqueta';

document.querySelectorAll<HTMLElement>('[data-maqueta]').forEach((raiz) => {
  const espacios: EspacioCalculado[] = JSON.parse(raiz.dataset.datos || '[]');
  const panel = raiz.querySelector<HTMLElement>('[data-panel]')!;
  const rects = Array.from(raiz.querySelectorAll<SVGRectElement>('.esp'));
  const btnTodo = raiz.querySelector<HTMLButtonElement>('[data-todo]')!;
  const nota = panel.querySelector('.maqueta__nota')?.outerHTML ?? '';

  const pintar = (titulo: string, sub: string, lineas: Linea[]) => {
    panel.innerHTML = `<h3>${titulo}</h3><p class="sub">${sub}</p>${tablaHTML(lineas)}${nota}`;
  };

  const elegir = (id: string) => {
    const e = espacios.find((x) => x.id === id);
    if (!e) return;
    rects.forEach((r) => r.setAttribute('aria-pressed', String(r.dataset.id === id)));
    btnTodo.setAttribute('aria-pressed', 'false');
    pintar(e.nombre, `${num2(e.w)} × ${num2(e.h)} m, ${num2(e.area)} m² de piso`, e.lineas);
  };

  const todo = () => {
    const suma = new Map<string, Linea>();
    for (const e of espacios) {
      for (const l of e.lineas) {
        const prev = suma.get(l.id);
        if (prev) { prev.cantidad = Math.round((prev.cantidad + l.cantidad) * 100) / 100; prev.total += l.total; }
        else suma.set(l.id, { ...l });
      }
    }
    const area = espacios.reduce((s, e) => s + e.area, 0);
    rects.forEach((r) => r.setAttribute('aria-pressed', 'true'));
    btnTodo.setAttribute('aria-pressed', 'true');
    pintar('Todo el apartamento', `${espacios.length} espacios, ${num2(area)} m² de piso`, Array.from(suma.values()));
  };

  rects.forEach((r) => {
    r.addEventListener('click', () => elegir(r.dataset.id!));
    r.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(r.dataset.id!); }
    });
  });
  btnTodo.addEventListener('click', todo);

  raiz.querySelectorAll<HTMLButtonElement>('[data-vista-btn]').forEach((b) => {
    b.addEventListener('click', () => {
      raiz.dataset.vista = b.dataset.vistaBtn!;
      raiz.querySelectorAll('[data-vista-btn]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    });
  });
});
