import { db } from '../../lib/api.js';

// Carga todo lo de una obra según lo que el rol puede ver (la base filtra igual por RLS).
export async function cargarObra(id) {
  const resumen = await db.uno('v_proyectos', id);
  if (!resumen) throw new Error('Esta obra no existe o no tienes acceso a ella.');
  const rol = resumen.mi_rol;
  const dinero = rol === 'admin' || rol === 'cliente';
  const eq = [['proyecto_id', id]];
  const [proyecto, items, avances, bitacora, medios, cortes, pagos, gastos] = await Promise.all([
    db.uno('proyectos', id),
    db.listar('v_items', { eq, orden: ['orden', 'creado'] }),
    db.listar('avances', { eq, orden: ['fecha', 'creado'], asc: false }),
    db.listar('bitacora', { eq, orden: ['fecha', 'creado'], asc: false }),
    db.listar('medios', { eq, orden: ['orden', 'creado'] }),
    dinero ? db.listar('v_cortes', { eq, orden: 'numero' }) : [],
    dinero ? db.listar('pagos', { eq, orden: ['fecha', 'creado'], asc: false }) : [],
    rol === 'admin' ? db.listar('gastos', { eq, orden: ['fecha', 'creado'], asc: false }) : [],
  ]);
  return { id, rol, dinero, resumen, proyecto, items, avances, bitacora, medios, cortes, pagos, gastos };
}
