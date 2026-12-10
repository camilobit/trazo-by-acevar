// Cálculos de control de obra hechos en el navegador a partir de los datos de la base.

// Semáforo de una obra: compara avance ejecutado contra tiempo transcurrido.
export function semaforo(p) {
  if (p.estado === 'terminada') return { tono: 'ok', texto: 'Terminada' };
  if (p.estado === 'suspendida') return { tono: 'alerta', texto: 'Suspendida' };
  if (p.estado === 'cotizacion') return { tono: 'neutro', texto: 'En cotización' };
  if (p.pct_tiempo === null || p.pct_tiempo === undefined) return { tono: 'neutro', texto: 'Sin cronograma' };
  const dif = Number(p.pct_ejecutado) - Number(p.pct_tiempo);
  if (dif >= -5) return { tono: 'ok', texto: dif > 5 ? 'Adelantada' : 'Al día' };
  if (dif >= -15) return { tono: 'alerta', texto: 'Ligeramente atrasada' };
  return { tono: 'mal', texto: 'Atrasada' };
}

// Curva S: avance acumulado (valor ejecutado / presupuesto) por fecha,
// y la línea programada lineal entre inicio y fin previsto.
export function curvaS(avances, items, proyecto) {
  const vu = new Map(items.map((i) => [i.id, Number(i.vr_mano_obra) + Number(i.vr_material)]));
  const total = items.reduce((s, i) => s + Number(i.cantidad) * (Number(i.vr_mano_obra) + Number(i.vr_material)), 0);
  if (!total) return { real: [], programado: [], total: 0 };
  const porDia = new Map();
  for (const a of avances) porDia.set(a.fecha, (porDia.get(a.fecha) || 0) + Number(a.cantidad) * (vu.get(a.item_id) || 0));
  const dias = [...porDia.keys()].sort();
  let acum = 0;
  const real = dias.map((d) => { acum += porDia.get(d); return { fecha: d, pct: (acum / total) * 100 }; });
  const programado = proyecto.fecha_inicio && proyecto.fecha_fin_prevista
    ? [{ fecha: proyecto.fecha_inicio, pct: 0 }, { fecha: proyecto.fecha_fin_prevista, pct: 100 }]
    : [];
  return { real, programado, total };
}

// Cantidades por ítem para un acta de corte: anterior, este corte y acumulado.
export function datosActa(corte, cortes, avances, items) {
  const numeroDe = new Map(cortes.map((c) => [c.id, c.numero]));
  const filas = items.map((i) => {
    let anterior = 0, este = 0;
    for (const a of avances) {
      if (a.item_id !== i.id || !a.corte_id) continue;
      const n = numeroDe.get(a.corte_id);
      if (a.corte_id === corte.id) este += Number(a.cantidad);
      else if (n < corte.numero) anterior += Number(a.cantidad);
    }
    const vu = Number(i.vr_mano_obra) + Number(i.vr_material);
    return { ...i, vu, anterior, este, acumulado: anterior + este, vrEste: Math.round(este * vu), vrAcumulado: Math.round((anterior + este) * vu) };
  });
  return {
    filas: filas.filter((f) => f.este !== 0 || f.anterior !== 0),
    totalEste: filas.reduce((s, f) => s + f.vrEste, 0),
    totalAcumulado: filas.reduce((s, f) => s + f.vrAcumulado, 0),
    presupuesto: items.reduce((s, i) => s + Math.round(Number(i.cantidad) * (Number(i.vr_mano_obra) + Number(i.vr_material))), 0),
  };
}

// Agrupa una lista por una clave conservando el orden de aparición.
export function agrupar(lista, clave) {
  const m = new Map();
  for (const x of lista) {
    const k = typeof clave === 'function' ? clave(x) : x[clave];
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return [...m.entries()];
}

// Exporta filas a CSV (separador ; para que Excel en español lo abra bien).
export function descargarCSV(nombre, encabezados, filas) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const texto = '﻿' + [encabezados, ...filas].map((f) => f.map(esc).join(';')).join('\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
