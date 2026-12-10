import { useMemo, useState } from 'react';
import { db } from '../../lib/api.js';
import { Link, navegar } from '../../lib/router.jsx';
import { Cargando, Aviso, Vacio, Barra, Insignia, Boton, Dato, useDatos } from '../../components/UI.jsx';
import ProyectoForm from '../../components/ProyectoForm.jsx';
import { ESTADOS, pesos, pct } from '../../lib/formato.js';
import { semaforo } from '../../lib/calculos.js';
import Icon from '../../components/Icon.jsx';

const FILTROS = [['activas', 'Activas'], ['ejecucion', 'En ejecución'], ['cotizacion', 'En cotización'], ['terminada', 'Terminadas'], ['todas', 'Todas']];

export default function Tablero() {
  const [filtro, setFiltro] = useState('activas');
  const [nueva, setNueva] = useState(false);
  const { cargando, datos, error } = useDatos(async () => {
    const [obras, solicitudes] = await Promise.all([
      db.listar('v_proyectos', { orden: 'creado', asc: false }),
      db.listar('solicitudes', { select: 'id', eq: [['estado', 'nueva']] }),
    ]);
    return { obras, nuevas: solicitudes.length };
  }, []);

  const obras = datos?.obras || [];
  const visibles = useMemo(() => obras.filter((p) =>
    filtro === 'todas' ? true : filtro === 'activas' ? p.estado === 'ejecucion' || p.estado === 'suspendida' || p.estado === 'cotizacion' : p.estado === filtro), [obras, filtro]);

  const enEjec = obras.filter((p) => p.estado === 'ejecucion');
  const sum = (lista, k) => lista.reduce((s, p) => s + Number(p[k] || 0), 0);
  const contratado = sum(enEjec, 'presupuestado');
  const ejecutado = sum(enEjec, 'ejecutado');
  const porCobrar = sum(obras, 'facturado') - sum(obras, 'pagado');
  const porFacturar = sum(obras, 'ejecutado') - sum(obras, 'facturado');
  const margen = sum(enEjec, 'ejecutado') - sum(enEjec, 'costo');

  return (
    <div className="pag">
      <header className="pag__enc">
        <div><h1>Tablero de obras</h1><p>Control de avance, cobros y costos de todas tus obras.</p></div>
        <Boton tipo="flexo" icono="mas" onClick={() => setNueva(true)}>Nueva obra</Boton>
      </header>

      {cargando ? <Cargando /> : error ? <Aviso tipo="error">{error}</Aviso> : (
        <>
          <section className="datos-f" aria-label="Indicadores generales">
            <Dato etiqueta="Obras en ejecución" valor={enEjec.length} sub={`${obras.length} en total`} />
            <Dato etiqueta="Contratado en ejecución" valor={pesos(contratado)} sub={`Ejecutado ${pesos(ejecutado)}`} />
            <Dato etiqueta="Por facturar" valor={pesos(porFacturar)} sub="Ejecutado sin corte aprobado" />
            <Dato etiqueta="Por cobrar" valor={pesos(porCobrar)} sub="Cortes aprobados sin pagar" tono={porCobrar > 0 ? 'alerta' : undefined} />
            <Dato etiqueta="Utilidad en curso" valor={pesos(margen)} sub="Ejecutado menos costos reales" tono={margen < 0 ? 'mal' : 'ok'} />
          </section>

          {datos.nuevas > 0 && (
            <Link to="/admin/solicitudes" className="banda-aviso"><Icon name="bandeja" />Tienes {datos.nuevas} {datos.nuevas === 1 ? 'solicitud nueva' : 'solicitudes nuevas'} de visita técnica.</Link>
          )}

          <div className="filtros" role="tablist" aria-label="Filtrar obras">
            {FILTROS.map(([k, t]) => (
              <button key={k} type="button" role="tab" aria-selected={filtro === k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{t}</button>
            ))}
          </div>

          {!visibles.length ? (
            <Vacio titulo={obras.length ? 'No hay obras con este filtro' : 'Crea tu primera obra'} accion={!obras.length && <Boton tipo="tinta" icono="mas" onClick={() => setNueva(true)}>Nueva obra</Boton>}>
              {!obras.length && 'Registra la obra, carga el presupuesto y empieza a medir avances.'}
            </Vacio>
          ) : (
            <div className="tabla-scroll">
              <table className="tabla tabla--obras">
                <thead>
                  <tr>
                    <th>Obra</th><th>Estado</th><th className="w-av">Avance vs. tiempo</th>
                    <th className="n">Presupuesto</th><th className="n">Por cobrar</th><th className="n">Utilidad</th><th aria-label="Alertas" />
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((p) => {
                    const s = semaforo(p);
                    const util = Number(p.ejecutado) - Number(p.costo || 0);
                    const cobrar = Number(p.facturado || 0) - Number(p.pagado || 0);
                    return (
                      <tr key={p.id} onClick={() => navegar(`/obra/${p.id}`)} className="fila-click">
                        <td>
                          <Link to={`/obra/${p.id}`} className="obra-n" onClick={(e) => e.stopPropagation()}>{p.nombre}</Link>
                          <span className="sub">{p.codigo}, {p.ciudad}{p.cliente_nombre ? `, ${p.cliente_nombre}` : ''}</span>
                        </td>
                        <td><Insignia tono={s.tono}>{p.estado === 'ejecucion' ? s.texto : ESTADOS[p.estado]}</Insignia></td>
                        <td>
                          <div className="av-cel"><b>{pct(p.pct_ejecutado)}</b><span>{p.pct_tiempo !== null ? `tiempo ${pct(p.pct_tiempo)}` : 'sin fechas'}</span></div>
                          <Barra valor={p.pct_ejecutado} marca={p.pct_tiempo} />
                        </td>
                        <td className="n">{pesos(p.presupuestado)}</td>
                        <td className={`n ${cobrar > 0 ? 't-alerta' : ''}`}>{pesos(cobrar)}</td>
                        <td className={`n ${util < 0 ? 't-mal' : ''}`}>{Number(p.ejecutado) > 0 ? pesos(util) : '—'}</td>
                        <td>{p.items_excedidos > 0 && <span className="alerta-i" title={`${p.items_excedidos} ítem(s) por encima de lo presupuestado`}><Icon name="alerta" size={16} />{p.items_excedidos}</span>}</td>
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
      <ProyectoForm abierto={nueva} onCerrar={() => setNueva(false)} onGuardado={(p) => navegar(`/obra/${p.id}/presupuesto`)} />
    </div>
  );
}
