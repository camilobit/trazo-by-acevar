import { useMemo, useState } from 'react';
import { db } from '../../lib/api.js';
import { Link, navegar } from '../../lib/router.jsx';
import { Cargando, Aviso, Vacio, Barra, Insignia, Boton, Dato, useDatos } from '../../components/UI.jsx';
import ProyectoForm from '../../components/ProyectoForm.jsx';
import { ESTADOS, ROLES, dinero, pct } from '../../lib/formato.js';
import { semaforo } from '../../lib/calculos.js';
import Icon from '../../components/Icon.jsx';

const FILTROS = [['activas', 'Activas'], ['ejecucion', 'En ejecución'], ['cotizacion', 'En cotización'], ['terminada', 'Terminadas'], ['todas', 'Todas']];
const GESTIONA = ['propietario', 'administrador'];

// Indicadores por moneda: nunca se suman pesos con dólares.
function Indicadores({ obras, conCostos }) {
  const monedas = [...new Set(obras.map((p) => p.moneda))];
  return monedas.map((m) => {
    const lista = obras.filter((p) => p.moneda === m);
    const enEjec = lista.filter((p) => p.estado === 'ejecucion');
    const sum = (l, k) => l.reduce((s, p) => s + Number(p[k] || 0), 0);
    const porCobrar = sum(lista, 'facturado') - sum(lista, 'pagado');
    const porFacturar = sum(lista, 'ejecutado') - sum(lista, 'facturado');
    const margen = sum(enEjec, 'ejecutado') - sum(enEjec, 'costo');
    const $ = (n) => dinero(n, m);
    return (
      <section key={m} className="datos-f" aria-label={`Indicadores en ${m}`}>
        {monedas.length > 1 && <p className="datos-f__t">Obras en {m === 'USD' ? 'dólares (USD)' : 'pesos (COP)'}</p>}
        <Dato etiqueta="Obras en ejecución" valor={enEjec.length} sub={`${lista.length} en total`} />
        <Dato etiqueta="Contratado en ejecución" valor={$(sum(enEjec, 'presupuestado'))} sub={`Ejecutado ${$(sum(enEjec, 'ejecutado'))}`} />
        <Dato etiqueta="Por facturar" valor={$(porFacturar)} sub="Ejecutado sin corte aprobado" />
        <Dato etiqueta="Por cobrar" valor={$(porCobrar)} sub="Cortes aprobados sin pagar" tono={porCobrar > 0 ? 'alerta' : undefined} />
        {conCostos && <Dato etiqueta="Utilidad en curso" valor={$(margen)} sub="Ejecutado menos costos reales" tono={margen < 0 ? 'mal' : 'ok'} />}
      </section>
    );
  });
}

export default function Tablero({ e }) {
  const [filtro, setFiltro] = useState('activas');
  const [nueva, setNueva] = useState(false);
  const gestiona = GESTIONA.includes(e.rol);
  const { cargando, datos, error } = useDatos(async () => {
    const [obras, solicitudes] = await Promise.all([
      db.listar('v_proyectos', { eq: [['empresa_id', e.id]], orden: 'creado', asc: false }),
      e.es_sitio && gestiona ? db.listar('solicitudes', { select: 'id', eq: [['estado', 'nueva'], ['empresa_id', e.id]] }) : [],
    ]);
    return { obras, nuevas: solicitudes.length };
  }, [e.id]);

  const obras = datos?.obras || [];
  const visibles = useMemo(() => obras.filter((p) =>
    filtro === 'todas' ? true : filtro === 'activas' ? ['ejecucion', 'suspendida', 'cotizacion'].includes(p.estado) : p.estado === filtro), [obras, filtro]);
  const conDinero = obras.filter((p) => p.permisos?.dinero);
  const conCostos = obras.some((p) => p.permisos?.costos);
  const verDinero = conDinero.length > 0;

  const titulo = ['director', 'residente'].includes(e.rol) ? 'Mis obras' : 'Obras';
  return (
    <div className="pag">
      <header className="pag__enc">
        <div>
          <h1>{titulo}</h1>
          <p>{e.nombre}{e.rol === 'soporte' ? ': acceso de soporte, solo lectura.' : ['director', 'residente'].includes(e.rol) ? `: obras asignadas a ti como ${ROLES[e.rol].toLowerCase()}.` : '.'}</p>
        </div>
        {gestiona && <Boton tipo="flexo" icono="mas" onClick={() => setNueva(true)}>Nueva obra</Boton>}
      </header>

      {cargando ? <Cargando /> : error ? <Aviso tipo="error">{error}</Aviso> : (
        <>
          {verDinero && <Indicadores obras={conDinero} conCostos={conCostos} />}

          {datos.nuevas > 0 && (
            <Link to={`/e/${e.id}/solicitudes`} className="banda-aviso"><Icon name="bandeja" />Tienes {datos.nuevas} {datos.nuevas === 1 ? 'solicitud nueva' : 'solicitudes nuevas'} de visita técnica.</Link>
          )}

          <div className="filtros" role="tablist" aria-label="Filtrar obras">
            {FILTROS.map(([k, t]) => (
              <button key={k} type="button" role="tab" aria-selected={filtro === k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{t}</button>
            ))}
          </div>

          {!visibles.length ? (
            <Vacio titulo={obras.length ? 'No hay obras con este filtro' : gestiona ? 'Crea tu primera obra' : 'Aún no tienes obras asignadas'}
              accion={!obras.length && gestiona && <Boton tipo="tinta" icono="mas" onClick={() => setNueva(true)}>Nueva obra</Boton>}>
              {!obras.length && (gestiona ? 'Registra la obra, carga el presupuesto y empieza a medir avances.' : 'Cuando el propietario o un administrador te asigne una obra, aparecerá aquí.')}
            </Vacio>
          ) : (
            <div className="tabla-scroll">
              <table className="tabla tabla--obras">
                <thead>
                  <tr>
                    <th>Obra</th><th>Estado</th><th className="w-av">Avance vs. tiempo</th>
                    {verDinero && <><th className="n">Presupuesto</th><th className="n">Por cobrar</th></>}
                    {conCostos && <th className="n">Utilidad</th>}
                    <th aria-label="Alertas" />
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((p) => {
                    const s = semaforo(p);
                    const $ = (n) => dinero(n, p.moneda);
                    const util = Number(p.ejecutado) - Number(p.costo || 0);
                    const cobrar = Number(p.facturado || 0) - Number(p.pagado || 0);
                    return (
                      <tr key={p.id} onClick={() => navegar(`/obra/${p.id}`)} className="fila-click">
                        <td>
                          <Link to={`/obra/${p.id}`} className="obra-n" onClick={(ev) => ev.stopPropagation()}>{p.nombre}</Link>
                          <span className="sub">{p.codigo}, {p.ciudad}{p.cliente_nombre ? `, ${p.cliente_nombre}` : ''}{p.moneda === 'USD' ? ', USD' : ''}</span>
                        </td>
                        <td><Insignia tono={s.tono}>{p.estado === 'ejecucion' ? s.texto : ESTADOS[p.estado]}</Insignia></td>
                        <td>
                          <div className="av-cel"><b>{pct(p.pct_ejecutado)}</b><span>{p.pct_tiempo !== null ? `tiempo ${pct(p.pct_tiempo)}` : 'sin fechas'}</span></div>
                          <Barra valor={p.pct_ejecutado} marca={p.pct_tiempo} />
                        </td>
                        {verDinero && <>
                          <td className="n">{$(p.presupuestado)}</td>
                          <td className={`n ${cobrar > 0 ? 't-alerta' : ''}`}>{p.permisos?.dinero ? $(cobrar) : '—'}</td>
                        </>}
                        {conCostos && <td className={`n ${util < 0 ? 't-mal' : ''}`}>{p.permisos?.costos && Number(p.ejecutado) > 0 ? $(util) : '—'}</td>}
                        <td>{p.items_excedidos > 0 && p.permisos?.editar && <span className="alerta-i" title={`${p.items_excedidos} ítem(s) por encima de lo presupuestado`}><Icon name="alerta" size={16} />{p.items_excedidos}</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="nota">La línea vertical en cada barra marca el tiempo transcurrido. Si el avance queda detrás de esa línea, la obra va atrasada.</p>
        </>
      )}
      {gestiona && <ProyectoForm abierto={nueva} empresa={e} onCerrar={() => setNueva(false)} onGuardado={(p) => navegar(`/obra/${p.id}/presupuesto`)} />}
    </div>
  );
}
