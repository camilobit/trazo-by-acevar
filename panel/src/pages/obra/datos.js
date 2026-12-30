import { db, rpc } from '../../lib/api.js';
import { dinero, redondear } from '../../lib/formato.js';

// Carga lo de una obra según lo que el rol puede ver. La base filtra igual: esto solo evita
// pedir lo que de todos modos llegaría vacío.
export async function cargarObra(id) {
  const resumen = await db.uno('v_proyectos', id);
  if (!resumen) throw new Error('Esta obra no existe o no tienes acceso a ella.');
  const permisos = resumen.permisos || {};
  const eq = [['proyecto_id', id]];
  const [proyecto, items, avances, bitacora, medios, cortes, pagos, gastos, indicadores] = await Promise.all([
    db.uno('proyectos', id),
    db.listar('v_items', { eq, orden: ['orden', 'creado'] }),
    db.listar('avances', { eq, orden: ['fecha', 'creado'], asc: false }),
    db.listar('bitacora', { eq, orden: ['fecha', 'creado'], asc: false }),
    db.listar('medios', { eq, orden: ['orden', 'creado'] }),
    permisos.dinero ? db.listar('v_cortes', { eq, orden: 'numero' }) : [],
    permisos.dinero ? db.listar('pagos', { eq, orden: ['fecha', 'creado'], asc: false }) : [],
    permisos.costos ? db.listar('gastos', { eq, orden: ['fecha', 'creado'], asc: false }) : [],
    rpc('indicadores', { p_proyecto: id }),
  ]);
  const moneda = resumen.moneda || 'COP';
  return {
    id, rol: resumen.mi_rol, permisos, dinero: Boolean(permisos.dinero), moneda,
    $: (n) => dinero(n, moneda), redondear: (n) => redondear(n, moneda),
    resumen, proyecto, items, avances, bitacora, medios, cortes, pagos, gastos, indicadores,
  };
}
