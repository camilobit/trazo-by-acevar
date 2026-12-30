import { useState } from 'react';
import { db } from '../../lib/api.js';
import { Boton, Modal, Campo, Aviso, Vacio, Dato, Insignia } from '../../components/UI.jsx';
import Anular from '../../components/Anular.jsx';
import { fecha, hoyISO, leerNumero } from '../../lib/formato.js';

const MEDIOS = ['Transferencia', 'Efectivo', 'Nequi', 'Daviplata', 'Consignación', 'Cheque', 'Zelle', 'ACH', 'Wire'];
const VACIO = { fecha: hoyISO(), valor: '', concepto: 'Abono', medio: 'Transferencia', referencia: '', corte_id: '' };

// Los pagos no se editan ni se borran: un error se corrige anulando (con motivo) y registrando de nuevo.
export default function Pagos({ d, recargar }) {
  const [form, setForm] = useState(null);
  const [anular, setAnular] = useState(null);
  const pesos = d.$;
  const p = d.resumen;
  const registra = d.permisos.pagos;
  const cortes = new Map(d.cortes.map((c) => [c.id, c]));
  const saldoContrato = Number(p.presupuestado) - Number(p.pagado || 0);

  return (
    <div className="pila">
      <section className="datos-f">
        <Dato etiqueta="Pagado por el cliente" valor={pesos(p.pagado)} />
        <Dato etiqueta="Saldo de cortes" valor={pesos(Number(p.facturado || 0) - Number(p.pagado || 0))} sub="Facturado menos pagado" tono={Number(p.facturado) > Number(p.pagado) ? 'alerta' : 'ok'} />
        <Dato etiqueta="Saldo del contrato" valor={pesos(saldoContrato)} sub="Presupuesto menos pagado" />
      </section>
      <section className="tarjeta">
        <div className="tarjeta__enc">
          <div><h2>Pagos recibidos</h2><p className="nota">Los pagos no se editan ni se borran. Si hay un error, anúlalo con el motivo y registra el correcto.</p></div>
          {registra && <Boton tipo="tinta" icono="mas" onClick={() => setForm({ ...VACIO, fecha: hoyISO() })}>Registrar pago</Boton>}
        </div>
        {!d.pagos.length ? <Vacio icono="documento" titulo="Sin pagos registrados">{registra ? 'Registra cada abono o pago de corte: el cliente lo verá en su panel.' : 'Contabilidad, el propietario o un administrador registran los pagos.'}</Vacio> : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead><tr><th>Fecha</th><th>Concepto</th><th>Medio</th><th>Corte</th><th className="n">Valor</th><th aria-label="Acciones" /></tr></thead>
              <tbody>
                {d.pagos.map((pg) => (
                  <tr key={pg.id} className={pg.anulado ? 'anulado' : ''}>
                    <td>{fecha(pg.fecha)}</td>
                    <td>{pg.concepto}{pg.referencia && <span className="sub">Ref. {pg.referencia}</span>}{pg.anulado && <span className="sub">Anulado el {fecha(pg.anulado_en)}: {pg.motivo_anulacion}</span>}</td>
                    <td>{pg.medio || '—'}</td>
                    <td>{pg.corte_id ? `Corte ${cortes.get(pg.corte_id)?.numero ?? ''}` : 'Anticipo / abono'}</td>
                    <td className="n">{pesos(pg.valor)}</td>
                    <td className="acc-fila">
                      {pg.anulado ? <Insignia tono="mal">Anulado</Insignia>
                        : registra && <button type="button" className="b b--mini" onClick={() => setAnular(pg)}>Anular</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {registra && <PagoForm form={form} setForm={setForm} d={d} onListo={recargar} />}
      <Anular registro={anular} tipo="pago" rpcNombre="anular_pago" descripcion={anular && `${pesos(anular.valor)}, ${anular.concepto}, ${fecha(anular.fecha)}`}
        onCerrar={() => setAnular(null)} onListo={recargar} />
    </div>
  );
}

function PagoForm({ form, setForm, d, onListo }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!form) return null;
  const pesos = d.$;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const cobrables = d.cortes.filter((c) => c.estado !== 'borrador');
  const cerrar = () => { setForm(null); setError(''); };

  async function guardar() {
    setError('');
    const valor = d.redondear(leerNumero(form.valor));
    if (!(valor > 0)) return setError('Escribe el valor del pago.');
    const fila = { fecha: form.fecha, valor, concepto: form.concepto.trim() || 'Abono', medio: form.medio || null, referencia: form.referencia.trim() || null, corte_id: form.corte_id || null };
    setOcupado(true);
    try { await db.insertar('pagos', { ...fila, proyecto_id: d.id }); await onListo(); cerrar(); }
    catch (e) { setError(e.message); } finally { setOcupado(false); }
  }

  return (
    <Modal titulo="Registrar pago" abierto onCerrar={cerrar}
      pie={<><Boton onClick={cerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Registrar</Boton></>}>
      <div className="form-g">
        <Campo etiqueta={`Valor (${d.moneda})`}><input value={form.valor} onChange={set('valor')} inputMode="decimal" placeholder="0" /></Campo>
        <Campo etiqueta="Fecha"><input type="date" value={form.fecha} max={hoyISO()} onChange={set('fecha')} /></Campo>
        <Campo etiqueta="Corte que paga" ayuda="Déjalo vacío si es un anticipo o abono general.">
          <select value={form.corte_id} onChange={(e) => {
            const c = cobrables.find((x) => x.id === e.target.value);
            setForm({ ...form, corte_id: e.target.value, ...(c ? { concepto: `Pago corte ${c.numero}`, valor: form.valor || String(Number(c.total) - Number(c.pagado)) } : {}) });
          }}>
            <option value="">Anticipo / abono general</option>
            {cobrables.map((c) => <option key={c.id} value={c.id}>Corte {c.numero}: saldo {pesos(Number(c.total) - Number(c.pagado))}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Concepto"><input value={form.concepto} onChange={set('concepto')} maxLength={160} /></Campo>
        <Campo etiqueta="Medio">
          <input value={form.medio} onChange={set('medio')} list="medios-pago" maxLength={40} />
          <datalist id="medios-pago">{MEDIOS.map((m) => <option key={m} value={m} />)}</datalist>
        </Campo>
        <Campo etiqueta="Referencia (opcional)"><input value={form.referencia} onChange={set('referencia')} maxLength={80} /></Campo>
      </div>
      <p className="nota">Revisa antes de registrar: el pago no se podrá editar, solo anular.</p>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
