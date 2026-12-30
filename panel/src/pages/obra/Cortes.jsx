import { useState } from 'react';
import { rpc, db } from '../../lib/api.js';
import { Link } from '../../lib/router.jsx';
import { Boton, Modal, Campo, Aviso, Vacio, Insignia, Dato, useConfirmar } from '../../components/UI.jsx';
import { fecha, hoyISO, ESTADOS_CORTE } from '../../lib/formato.js';
import Icon from '../../components/Icon.jsx';

const TONO = { borrador: 'neutro', aprobado: 'alerta', pagado: 'ok' };

export default function Cortes({ d, recargar }) {
  const admin = d.permisos.editar;
  const pesos = d.$;
  const [nuevo, setNuevo] = useState(false);
  const [error, setError] = useState('');
  const [confirmar, dialogo] = useConfirmar();
  const p = d.resumen;
  const vu = new Map(d.items.map((i) => [i.id, Number(i.vr_unitario)]));
  const sinCortar = d.avances.filter((a) => !a.corte_id);
  const valorSinCortar = sinCortar.reduce((s, a) => s + Number(a.cantidad) * (vu.get(a.item_id) || 0), 0);

  async function accion(fn, msg, opciones) {
    if (msg && !(await confirmar(msg, opciones))) return;
    setError('');
    try { await fn(); await recargar(); } catch (e) { setError(e.message); }
  }

  return (
    <div className="pila">
      <section className="datos-f">
        <Dato etiqueta="Facturado en cortes" valor={pesos(p.facturado)} />
        <Dato etiqueta="Pagado" valor={pesos(p.pagado)} />
        <Dato etiqueta="Saldo por pagar" valor={pesos(Number(p.facturado || 0) - Number(p.pagado || 0))} sub="Cortes aprobados menos todos los pagos, incluidos anticipos" tono={Number(p.facturado) > Number(p.pagado) ? 'alerta' : 'ok'} />
        {admin && <Dato etiqueta="Ejecutado sin cortar" valor={pesos(valorSinCortar)} sub={`${sinCortar.length} mediciones`} />}
      </section>

      <section className="tarjeta">
        <div className="tarjeta__enc">
          <div><h2>Actas de corte</h2><p className="nota">Cada corte agrupa lo medido en un periodo. Al aprobarlo queda fijo y se puede cobrar.</p></div>
          {admin && <Boton tipo="tinta" icono="mas" onClick={() => setNuevo(true)} disabled={!sinCortar.length}>Crear corte</Boton>}
        </div>
        <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>
        {!d.cortes.length ? (
          <Vacio icono="documento" titulo="Aún no hay cortes">{admin ? 'Cuando tengas avances medidos, crea un corte para cobrarlos.' : 'Aquí aparecerán las actas de corte de tu obra.'}</Vacio>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead><tr><th>Corte</th><th>Fecha</th><th>Estado</th><th className="n">Valor</th><th className="n">Pagado</th><th className="n">Saldo</th><th aria-label="Acciones" /></tr></thead>
              <tbody>
                {[...d.cortes].reverse().map((c) => (
                  <tr key={c.id}>
                    <td><b>Corte {c.numero}</b>{c.observaciones && <span className="sub">{c.observaciones}</span>}</td>
                    <td>{fecha(c.fecha)}</td>
                    <td><Insignia tono={TONO[c.estado]}>{ESTADOS_CORTE[c.estado]}</Insignia></td>
                    <td className="n">{pesos(c.total)}</td>
                    <td className="n">{pesos(c.pagado)}</td>
                    <td className="n">{pesos(Number(c.total) - Number(c.pagado))}</td>
                    <td className="acc-fila">
                      <Link to={`/obra/${d.id}/corte/${c.id}`} className="b b--linea b--p"><Icon name="documento" size={15} />Acta</Link>
                      {admin && c.estado === 'borrador' && <>
                        <Boton tipo="tinta" className="b--p" onClick={() => accion(() => rpc('aprobar_corte', { p_corte: c.id }), `¿Aprobar el corte ${c.numero} por ${pesos(c.total)}? Después no se podrán cambiar sus mediciones sin reabrirlo.`, { boton: 'Aprobar' })}>Aprobar</Boton>
                        <button type="button" className="icono-b" aria-label={`Eliminar corte ${c.numero}`} onClick={() => accion(() => db.borrar('cortes', c.id), `¿Eliminar el corte ${c.numero}? Sus mediciones vuelven a quedar sin cortar.`, { boton: 'Eliminar', peligro: true })}><Icon name="borrar" size={16} /></button>
                      </>}
                      {admin && c.estado === 'aprobado' && Number(c.pagado) === 0 && (
                        <Boton className="b--p" onClick={() => accion(() => rpc('reabrir_corte', { p_corte: c.id }), `¿Reabrir el corte ${c.numero} para corregirlo?`, { boton: 'Reabrir' })}>Reabrir</Boton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {d.rol === 'cliente' && (
        <section className="tarjeta">
          <h2>Pagos registrados</h2>
          {!d.pagos.length ? <p className="nota">Todavía no hay pagos registrados.</p> : (
            <table className="tabla">
              <thead><tr><th>Fecha</th><th>Concepto</th><th className="n">Valor</th></tr></thead>
              <tbody>{d.pagos.map((pg) => (
                <tr key={pg.id} className={pg.anulado ? 'anulado' : ''}>
                  <td>{fecha(pg.fecha)}</td>
                  <td>{pg.concepto}{pg.medio && <span className="sub">{pg.medio}</span>}{pg.anulado && <span className="sub">Anulado: {pg.motivo_anulacion}</span>}</td>
                  <td className="n">{pesos(pg.valor)}</td>
                </tr>))}</tbody>
            </table>
          )}
        </section>
      )}

      {admin && <NuevoCorte abierto={nuevo} onCerrar={() => setNuevo(false)} d={d} onListo={recargar} />}
      {dialogo}
    </div>
  );
}

function NuevoCorte({ abierto, onCerrar, d, onListo }) {
  const pesos = d.$;
  const [hasta, setHasta] = useState(hoyISO());
  const [obs, setObs] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const vu = new Map(d.items.map((i) => [i.id, Number(i.vr_unitario)]));
  const incluidos = d.avances.filter((a) => !a.corte_id && a.fecha <= hasta);
  const valor = incluidos.reduce((s, a) => s + Number(a.cantidad) * (vu.get(a.item_id) || 0), 0);

  async function crear() {
    setError(''); setOcupado(true);
    try { await rpc('crear_corte', { p_proyecto: d.id, p_hasta: hasta, p_observaciones: obs.trim() || null }); await onListo(); setObs(''); onCerrar(); }
    catch (e) { setError(e.message); } finally { setOcupado(false); }
  }
  return (
    <Modal titulo={`Crear corte ${d.cortes.length + 1}`} abierto={abierto} onCerrar={onCerrar}
      pie={<><Boton onClick={onCerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={crear} cargando={ocupado} disabled={!incluidos.length}>Crear corte</Boton></>}>
      <div className="form-v">
        <Campo etiqueta="Incluir mediciones hasta" ayuda="Entran todas las mediciones sin cortar hasta esta fecha."><input type="date" value={hasta} max={hoyISO()} onChange={(e) => setHasta(e.target.value)} /></Campo>
        <Campo etiqueta="Observaciones (opcional)"><textarea rows={3} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={2000} /></Campo>
        <p className="nota">Entrarían <b>{incluidos.length}</b> mediciones por <b>{pesos(valor)}</b>. El corte queda en borrador: puedes revisar el acta antes de aprobarlo.</p>
      </div>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
