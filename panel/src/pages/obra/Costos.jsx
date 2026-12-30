import { useState } from 'react';
import { db } from '../../lib/api.js';
import { supabase } from '../../lib/supabase.js';
import { Boton, Modal, Campo, Aviso, Vacio, Dato, Barra, Insignia } from '../../components/UI.jsx';
import Anular from '../../components/Anular.jsx';
import { fecha, hoyISO, leerNumero, pct, CATEGORIAS, slugify } from '../../lib/formato.js';
import { descargarCSV } from '../../lib/calculos.js';
import Icon from '../../components/Icon.jsx';

const VACIO = { fecha: hoyISO(), categoria: 'mano_obra', descripcion: '', proveedor: '', valor: '', item_id: '' };

export default function Costos({ d, recargar }) {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [anular, setAnular] = useState(null);
  const pesos = d.$;
  const registra = d.permisos.gastos;
  const anula = d.permisos.pagos;
  const vigentes = d.gastos.filter((g) => !g.anulado);
  const p = d.resumen;
  const costo = Number(p.costo || 0);
  const ejecutado = Number(p.ejecutado);
  const utilidad = ejecutado - costo;
  const porCat = Object.keys(CATEGORIAS).map((k) => ({ k, v: vigentes.filter((g) => g.categoria === k).reduce((s, g) => s + Number(g.valor), 0) })).filter((x) => x.v > 0);
  const itemDe = new Map(d.items.map((i) => [i.id, i]));

  async function verSoporte(g) {
    const { data, error: er } = await supabase.storage.from('obras').createSignedUrl(g.soporte, 600);
    if (er) return setError(er.message);
    window.open(data.signedUrl, '_blank', 'noopener');
  }

  return (
    <div className="pila">
      <Aviso>Esta sección es privada: ni el cliente ni el residente pueden verla. Los costos no se editan ni se borran: se anulan con motivo.</Aviso>
      <section className="datos-f">
        <Dato etiqueta="Valor ejecutado" valor={pesos(ejecutado)} sub="Lo que vale lo construido" />
        <Dato etiqueta="Costos reales" valor={pesos(costo)} sub={`${vigentes.length} registros vigentes`} />
        <Dato etiqueta="Utilidad" valor={pesos(utilidad)} sub={ejecutado > 0 ? `Margen ${pct((utilidad / ejecutado * 100).toFixed(1))}` : 'Sin ejecución'} tono={utilidad < 0 ? 'mal' : 'ok'} />
        <Dato etiqueta="Presupuesto disponible" valor={pesos(Number(p.presupuestado) - costo)} sub="Presupuesto menos costos" />
      </section>
      <div className="dos-col dos-col--inv">
        <section className="tarjeta">
          <div className="tarjeta__enc">
            <h2>Costos de la obra</h2>
            <div className="acciones">
              {d.gastos.length > 0 && <Boton icono="descargar" onClick={() => descargarCSV(`costos-${p.codigo}.csv`, ['Fecha', 'Categoría', 'Descripción', 'Proveedor', 'Actividad', `Valor (${d.moneda})`, 'Estado', 'Motivo de anulación'], d.gastos.map((g) => [g.fecha, CATEGORIAS[g.categoria], g.descripcion, g.proveedor || '', itemDe.get(g.item_id)?.descripcion || '', g.valor, g.anulado ? 'Anulado' : 'Vigente', g.motivo_anulacion || '']))}>CSV</Boton>}
              {registra && <Boton tipo="tinta" icono="mas" onClick={() => setForm({ ...VACIO, fecha: hoyISO() })}>Registrar costo</Boton>}
            </div>
          </div>
          <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>
          {!d.gastos.length ? <Vacio icono="documento" titulo="Sin costos registrados">Registra nómina, materiales, transporte y demás para conocer la utilidad real de la obra.</Vacio> : (
            <div className="tabla-scroll">
              <table className="tabla">
                <thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th className="n">Valor</th><th aria-label="Acciones" /></tr></thead>
                <tbody>
                  {d.gastos.map((g) => (
                    <tr key={g.id} className={g.anulado ? 'anulado' : ''}>
                      <td>{fecha(g.fecha)}</td>
                      <td>{g.descripcion}<span className="sub">{[g.proveedor, itemDe.get(g.item_id)?.descripcion].filter(Boolean).join(', ')}</span>{g.anulado && <span className="sub">Anulado el {fecha(g.anulado_en)}: {g.motivo_anulacion}</span>}</td>
                      <td>{CATEGORIAS[g.categoria]}</td>
                      <td className="n">{pesos(g.valor)}</td>
                      <td className="acc-fila">
                        {g.soporte && <button type="button" className="icono-b" aria-label="Ver soporte" onClick={() => verSoporte(g)}><Icon name="documento" size={16} /></button>}
                        {g.anulado ? <Insignia tono="mal">Anulado</Insignia>
                          : anula && <button type="button" className="b b--mini" onClick={() => setAnular(g)}>Anular</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="tarjeta">
          <h2>Por categoría</h2>
          {!porCat.length ? <p className="nota">Sin datos todavía.</p> : (
            <ul className="caps">
              {porCat.sort((a, b) => b.v - a.v).map((c) => (
                <li key={c.k}><div><span>{CATEGORIAS[c.k]}</span><b>{pesos(c.v)}</b></div><Barra valor={(c.v / costo) * 100} etiqueta={CATEGORIAS[c.k]} /></li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {registra && <GastoForm form={form} setForm={setForm} d={d} onListo={recargar} />}
      <Anular registro={anular} tipo="costo" rpcNombre="anular_gasto" descripcion={anular && `${pesos(anular.valor)}, ${anular.descripcion}, ${fecha(anular.fecha)}`}
        onCerrar={() => setAnular(null)} onListo={recargar} />
    </div>
  );
}

function GastoForm({ form, setForm, d, onListo }) {
  const [error, setError] = useState('');
  const [archivo, setArchivo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  if (!form) return null;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const cerrar = () => { setForm(null); setError(''); setArchivo(null); };

  async function guardar() {
    setError('');
    const valor = d.redondear(leerNumero(form.valor));
    if (form.descripcion.trim().length < 2) return setError('Describe el costo.');
    if (!(valor > 0)) return setError('Escribe el valor.');
    setOcupado(true);
    try {
      let soporte = null;
      if (archivo) {
        const ext = (archivo.name.match(/\.(\w{1,6})$/) || [, 'pdf'])[1];
        soporte = `${d.id}/soportes/${Date.now().toString(36)}-${slugify(archivo.name.replace(/\.\w+$/, '')) || 'soporte'}.${ext}`;
        const { error: er } = await supabase.storage.from('obras').upload(soporte, archivo, { contentType: archivo.type || 'application/octet-stream' });
        if (er) throw er;
      }
      const fila = { fecha: form.fecha, categoria: form.categoria, descripcion: form.descripcion.trim(), proveedor: form.proveedor.trim() || null, valor, item_id: form.item_id || null, soporte };
      await db.insertar('gastos', { ...fila, proyecto_id: d.id });
      await onListo(); cerrar();
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }

  return (
    <Modal titulo="Registrar costo" abierto onCerrar={cerrar}
      pie={<><Boton onClick={cerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Guardar</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Descripción" ancho="full"><input value={form.descripcion} onChange={set('descripcion')} maxLength={200} placeholder="Ej.: Nómina semana 2, 3 oficiales" /></Campo>
        <Campo etiqueta={`Valor (${d.moneda})`}><input value={form.valor} onChange={set('valor')} inputMode="decimal" /></Campo>
        <Campo etiqueta="Fecha"><input type="date" value={form.fecha} max={hoyISO()} onChange={set('fecha')} /></Campo>
        <Campo etiqueta="Categoría">
          <select value={form.categoria} onChange={set('categoria')}>{Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Campo>
        <Campo etiqueta="Proveedor (opcional)"><input value={form.proveedor} onChange={set('proveedor')} maxLength={120} /></Campo>
        <Campo etiqueta="Actividad relacionada (opcional)" ancho="full">
          <select value={form.item_id} onChange={set('item_id')}>
            <option value="">General de la obra</option>
            {d.items.map((i) => <option key={i.id} value={i.id}>{i.capitulo}: {i.descripcion}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Soporte (factura o recibo)" ancho="full" ayuda="Foto o PDF, opcional. Adjúntalo ahora: después no se puede agregar.">
          <input type="file" accept="image/*,.pdf" onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
        </Campo>
      </div>
      <p className="nota">Revisa antes de registrar: el costo no se podrá editar, solo anular.</p>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
