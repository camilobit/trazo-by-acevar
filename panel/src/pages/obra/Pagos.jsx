import { useState } from 'react';
import { db } from '../../lib/api.js';
import { Boton, Modal, Campo, Aviso, Vacio, Dato, useConfirmar } from '../../components/UI.jsx';
import { pesos, fecha, hoyISO, leerNumero } from '../../lib/formato.js';
import Icon from '../../components/Icon.jsx';

const MEDIOS = ['Transferencia', 'Efectivo', 'Nequi', 'Daviplata', 'Consignación', 'Cheque'];
const VACIO = { fecha: hoyISO(), valor: '', concepto: 'Abono', medio: 'Transferencia', referencia: '', corte_id: '' };

export default function Pagos({ d, recargar }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [confirmar, dialogo] = useConfirmar();
  const p = d.resumen;
  const cortes = new Map(d.cortes.map((c) => [c.id, c]));
  const saldoContrato = Number(p.presupuestado) - Number(p.pagado || 0);

  async function borrar(pg) {
    if (!(await confirmar(`¿Borrar el pago de ${pesos(pg.valor)} del ${fecha(pg.fecha)}?`, { boton: 'Borrar', peligro: true }))) return;
    try { await db.borrar('pagos', pg.id); await recargar(); } catch (e) { setError(e.message); }
  }

  return (
    <div className="pila">
      <section className="datos-f">
        <Dato etiqueta="Pagado por el cliente" valor={pesos(p.pagado)} />
        <Dato etiqueta="Saldo de cortes" valor={pesos(Number(p.facturado || 0) - Number(p.pagado || 0))} sub="Facturado menos pagado" tono={Number(p.facturado) > Number(p.pagado) ? 'alerta' : 'ok'} />
        <Dato etiqueta="Saldo del contrato" valor={pesos(saldoContrato)} sub="Presupuesto menos pagado" />
      </section>
      <section className="tarjeta">
        <div className="tarjeta__enc">
          <h2>Pagos recibidos</h2>
          <Boton tipo="tinta" icono="mas" onClick={() => setForm({ ...VACIO, fecha: hoyISO() })}>Registrar pago</Boton>
        </div>
        <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>
        {!d.pagos.length ? <Vacio icono="documento" titulo="Sin pagos registrados">Registra cada abono o pago de corte: el cliente lo verá en su panel.</Vacio> : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead><tr><th>Fecha</th><th>Concepto</th><th>Medio</th><th>Corte</th><th className="n">Valor</th><th aria-label="Acciones" /></tr></thead>
              <tbody>
                {d.pagos.map((pg) => (
                  <tr key={pg.id}>
                    <td>{fecha(pg.fecha)}</td>
                    <td>{pg.concepto}{pg.referencia && <span className="sub">Ref. {pg.referencia}</span>}</td>
                    <td>{pg.medio || '—'}</td>
                    <td>{pg.corte_id ? `Corte ${cortes.get(pg.corte_id)?.numero ?? ''}` : 'Anticipo / abono'}</td>
                    <td className="n">{pesos(pg.valor)}</td>
                    <td className="acc-fila">
                      <button type="button" className="icono-b" aria-label="Editar pago" onClick={() => setForm({ ...pg, valor: String(pg.valor), corte_id: pg.corte_id || '', referencia: pg.referencia || '', medio: pg.medio || '' })}><Icon name="editar" size={16} /></button>
                      <button type="button" className="icono-b" aria-label="Borrar pago" onClick={() => borrar(pg)}><Icon name="borrar" size={16} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <PagoForm form={form} setForm={setForm} d={d} onListo={recargar} />
      {dialogo}
    </div>
  );
}

function PagoForm({ form, setForm, d, onListo }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!form) return null;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const cobrables = d.cortes.filter((c) => c.estado !== 'borrador');
  const cerrar = () => { setForm(null); setError(''); };

  async function guardar() {
    setError('');
    const valor = Math.round(leerNumero(form.valor));
    if (!(valor > 0)) return setError('Escribe el valor del pago.');
    const fila = { fecha: form.fecha, valor, concepto: form.concepto.trim() || 'Abono', medio: form.medio || null, referencia: form.referencia.trim() || null, corte_id: form.corte_id || null };
    setOcupado(true);
    try {
      if (form.id) await db.actualizar('pagos', form.id, fila);
      else await db.insertar('pagos', { ...fila, proyecto_id: d.id });
      await onListo(); cerrar();
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }

  return (
    <Modal titulo={form.id ? 'Editar pago' : 'Registrar pago'} abierto onCerrar={cerrar}
      pie={<><Boton onClick={cerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Guardar</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Valor"><input value={form.valor} onChange={set('valor')} inputMode="numeric" placeholder="0" /></Campo>
        <Campo etiqueta="Fecha"><input type="date" value={form.fecha} max={hoyISO()} onChange={set('fecha')} /></Campo>
        <Campo etiqueta="Corte que paga" ayuda="Déjalo vacío si es un anticipo o abono general.">
          <select value={form.corte_id} onChange={(e) => {
            const c = cobrables.find((x) => x.id === e.target.value);
            setForm({ ...form, corte_id: e.target.value, ...(c && !form.id ? { concepto: `Pago corte ${c.numero}`, valor: form.valor || String(Number(c.total) - Number(c.pagado)) } : {}) });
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
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
