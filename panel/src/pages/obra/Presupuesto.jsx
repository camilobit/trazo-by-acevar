import { useMemo, useState } from 'react';
import { db } from '../../lib/api.js';
import { Boton, Modal, Campo, Aviso, Barra, Vacio, useConfirmar } from '../../components/UI.jsx';
import { num, leerNumero } from '../../lib/formato.js';
import { agrupar, descargarCSV } from '../../lib/calculos.js';
import Icon from '../../components/Icon.jsx';

const VACIO = { capitulo: '', codigo: '', descripcion: '', unidad: 'm²', cantidad: '', vr_mano_obra: '', vr_material: '0' };
const UNIDADES = ['m²', 'm', 'm³', 'und', 'gl', 'kg', 'día'];

export default function Presupuesto({ d, recargar }) {
  const admin = d.permisos.editar;
  const conValores = d.permisos.dinero;
  const pesos = d.$;
  const [form, setForm] = useState(null);
  const [importar, setImportar] = useState(false);
  const [error, setError] = useState('');
  const [confirmar, dialogo] = useConfirmar();
  const grupos = useMemo(() => agrupar(d.items, 'capitulo'), [d.items]);
  const tot = d.items.reduce((a, i) => ({ p: a.p + Number(i.vr_presupuestado), e: a.e + Number(i.vr_ejecutado) }), { p: 0, e: 0 });

  async function borrar(i) {
    if (!(await confirmar(`¿Borrar "${i.descripcion}" del presupuesto?`, { boton: 'Borrar', peligro: true }))) return;
    try { await db.borrar('items', i.id); await recargar(); } catch (e) { setError(e.message); }
  }

  function exportar() {
    descargarCSV(`presupuesto-${d.resumen.codigo}.csv`,
      ['Capítulo', 'Código', 'Descripción', 'Unidad', 'Cantidad', 'Vr. mano de obra', 'Vr. material', 'Vr. unitario', 'Vr. total', 'Ejecutado', 'Vr. ejecutado'],
      d.items.map((i) => [i.capitulo, i.codigo || '', i.descripcion, i.unidad, i.cantidad, i.vr_mano_obra, i.vr_material, i.vr_unitario, i.vr_presupuestado, i.ejecutado, i.vr_ejecutado]));
  }

  return (
    <section className="tarjeta">
      <div className="tarjeta__enc">
        <div>
          <h2>{conValores ? 'Presupuesto' : 'Cantidades de obra'}</h2>
          {conValores && <p className="nota">Valor unitario = mano de obra{d.resumen.modalidad === 'obra_completa' ? ' + material' : ''}. Lo ejecutado sale de los avances medidos.</p>}
        </div>
        <div className="acciones">
          {d.items.length > 0 && conValores && <Boton icono="descargar" onClick={exportar}>Descargar CSV</Boton>}
          {admin && <Boton icono="subir" onClick={() => setImportar(true)}>Pegar desde Excel</Boton>}
          {admin && <Boton tipo="tinta" icono="mas" onClick={() => setForm({ ...VACIO, capitulo: grupos.at(-1)?.[0] || 'General' })}>Agregar ítem</Boton>}
        </div>
      </div>
      <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>

      {!d.items.length ? (
        <Vacio icono="regla" titulo="El presupuesto está vacío" accion={admin && <Boton tipo="tinta" icono="subir" onClick={() => setImportar(true)}>Pegar desde Excel</Boton>}>
          {admin ? 'Agrega las actividades una por una o pégalas desde una hoja de cálculo.' : 'El ingeniero aún no ha cargado el presupuesto.'}
        </Vacio>
      ) : (
        <div className="tabla-scroll">
          <table className="tabla tabla--pres">
            <thead>
              <tr>
                <th>Actividad</th><th>Und</th><th className="n">Cantidad</th><th className="n">Ejecutado</th><th className="w-av">Avance</th>
                {conValores && <><th className="n">Vr. unitario</th><th className="n">Vr. total</th><th className="n">Vr. ejecutado</th></>}
                {admin && <th aria-label="Acciones" />}
              </tr>
            </thead>
            {grupos.map(([cap, its]) => (
              <tbody key={cap}>
                <tr className="fila-cap"><th colSpan={conValores ? (admin ? 9 : 8) : 5} scope="colgroup">{cap}
                  {conValores && <span>{pesos(its.reduce((s, i) => s + Number(i.vr_presupuestado), 0))}</span>}</th></tr>
                {its.map((i) => {
                  const exc = Number(i.ejecutado) > Number(i.cantidad);
                  return (
                    <tr key={i.id}>
                      <td>{i.codigo && <span className="cod">{i.codigo}</span>}{i.descripcion}</td>
                      <td>{i.unidad}</td>
                      <td className="n">{num(i.cantidad)}</td>
                      <td className={`n ${exc ? 't-mal' : ''}`}>{num(i.ejecutado)}{exc && <Icon name="alerta" size={13} />}</td>
                      <td><Barra valor={i.pct ?? 0} etiqueta={`Avance de ${i.descripcion}`} /></td>
                      {conValores && <><td className="n">{pesos(i.vr_unitario)}</td><td className="n">{pesos(i.vr_presupuestado)}</td><td className="n">{pesos(i.vr_ejecutado)}</td></>}
                      {admin && (
                        <td className="acc-fila">
                          <button type="button" className="icono-b" aria-label={`Editar ${i.descripcion}`} onClick={() => setForm(i)}><Icon name="editar" size={16} /></button>
                          <button type="button" className="icono-b" aria-label={`Borrar ${i.descripcion}`} onClick={() => borrar(i)}><Icon name="borrar" size={16} /></button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            ))}
            {conValores && (
              <tfoot>
                <tr><td colSpan={6}>Total</td><td className="n">{pesos(tot.p)}</td><td className="n">{pesos(tot.e)}</td>{admin && <td />}</tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {admin && <ItemForm item={form} onCerrar={() => setForm(null)} proyectoId={d.id} orden={d.items.length} modalidad={d.resumen.modalidad} d={d} onGuardado={recargar} />}
      {admin && <Importar abierto={importar} onCerrar={() => setImportar(false)} proyectoId={d.id} orden={d.items.length} d={d} onGuardado={recargar} />}
      {dialogo}
    </section>
  );
}

function ItemForm({ item, onCerrar, proyectoId, orden, modalidad, d, onGuardado }) {
  const pesos = d.$;
  const [f, setF] = useState(VACIO);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [abiertoPara, setAbiertoPara] = useState(null);
  if (item && abiertoPara !== item) {
    setAbiertoPara(item);
    setF(Object.fromEntries(Object.keys(VACIO).map((k) => [k, item[k] === null || item[k] === undefined ? VACIO[k] : String(item[k])])));
    setError('');
  }
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const vu = (leerNumero(f.vr_mano_obra) || 0) + (leerNumero(f.vr_material) || 0);

  async function guardar() {
    setError('');
    const fila = {
      capitulo: f.capitulo.trim() || 'General', codigo: f.codigo.trim() || null, descripcion: f.descripcion.trim(), unidad: f.unidad.trim(),
      cantidad: leerNumero(f.cantidad), vr_mano_obra: d.redondear(leerNumero(f.vr_mano_obra) || 0), vr_material: d.redondear(leerNumero(f.vr_material) || 0),
    };
    if (fila.descripcion.length < 2) return setError('Escribe la descripción de la actividad.');
    if (!fila.unidad) return setError('Escribe la unidad.');
    if (!(fila.cantidad >= 0)) return setError('La cantidad debe ser un número.');
    setOcupado(true);
    try {
      if (item.id) await db.actualizar('items', item.id, fila);
      else await db.insertar('items', { ...fila, proyecto_id: proyectoId, orden }, 'id');
      await onGuardado(); setAbiertoPara(null); onCerrar();
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }

  const cerrar = () => { setAbiertoPara(null); onCerrar(); };
  return (
    <Modal titulo={item?.id ? 'Editar ítem' : 'Agregar ítem'} abierto={Boolean(item)} onCerrar={cerrar} ancho={680}
      pie={<><Boton onClick={cerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Guardar</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Capítulo" ayuda="Ej.: Preliminares, Pisos, Muros, Baños."><input value={f.capitulo} onChange={set('capitulo')} maxLength={80} /></Campo>
        <Campo etiqueta="Código (opcional)"><input value={f.codigo} onChange={set('codigo')} maxLength={20} placeholder="2.1" /></Campo>
        <Campo etiqueta="Descripción de la actividad" ancho="full"><input value={f.descripcion} onChange={set('descripcion')} maxLength={300} /></Campo>
        <Campo etiqueta="Unidad">
          <input value={f.unidad} onChange={set('unidad')} list="unidades" maxLength={12} />
          <datalist id="unidades">{UNIDADES.map((u) => <option key={u} value={u} />)}</datalist>
        </Campo>
        <Campo etiqueta="Cantidad presupuestada"><input value={f.cantidad} onChange={set('cantidad')} inputMode="decimal" /></Campo>
        <Campo etiqueta={`Valor mano de obra por unidad (${d.moneda})`}><input value={f.vr_mano_obra} onChange={set('vr_mano_obra')} inputMode="decimal" /></Campo>
        <Campo etiqueta={`Valor material por unidad (${d.moneda})`} ayuda={modalidad === 'mano_obra' ? 'Déjalo en 0 si el cliente compra los materiales.' : undefined}><input value={f.vr_material} onChange={set('vr_material')} inputMode="decimal" /></Campo>
      </div>
      <p className="nota">Valor unitario: <b>{pesos(vu)}</b>. Total: <b>{pesos(vu * (leerNumero(f.cantidad) || 0))}</b>.</p>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}

// Pegar filas copiadas de Excel o Google Sheets.
function Importar({ abierto, onCerrar, proyectoId, orden, d, onGuardado }) {
  const pesos = d.$;
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const { filas, malas } = useMemo(() => {
    const filas = [], malas = [];
    texto.split(/\r?\n/).forEach((linea, n) => {
      if (!linea.trim()) return;
      const c = linea.split('\t').map((x) => x.trim());
      if (c.length < 5) { malas.push(n + 1); return; }
      const [capitulo, codigo, descripcion, unidad, cantidad, mo = '0', mat = '0'] = c;
      const fila = { capitulo: capitulo || 'General', codigo: codigo || null, descripcion, unidad, cantidad: leerNumero(cantidad), vr_mano_obra: d.redondear(leerNumero(mo) || 0), vr_material: d.redondear(leerNumero(mat) || 0) };
      if (!descripcion || !unidad || !(fila.cantidad >= 0) || Number.isNaN(fila.cantidad)) {
        if (n === 0 && Number.isNaN(fila.cantidad)) return; // fila de encabezados
        malas.push(n + 1); return;
      }
      filas.push(fila);
    });
    return { filas, malas };
  }, [texto, d]);

  async function guardar() {
    setError(''); setOcupado(true);
    try {
      await db.insertarVarios('items', filas.map((f, i) => ({ ...f, proyecto_id: proyectoId, orden: orden + i })));
      await onGuardado(); setTexto(''); onCerrar();
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }
  const total = filas.reduce((s, f) => s + f.cantidad * (f.vr_mano_obra + f.vr_material), 0);

  return (
    <Modal titulo="Pegar presupuesto desde Excel" abierto={abierto} onCerrar={onCerrar} ancho={860}
      pie={<><Boton onClick={onCerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado} disabled={!filas.length}>Agregar {filas.length || ''} ítems</Boton></>}>
      <p className="nota">En tu hoja, organiza las columnas en este orden, selecciónalas y pégalas abajo (Ctrl+V):</p>
      <ol className="cols-guia"><li>Capítulo</li><li>Código</li><li>Descripción</li><li>Unidad</li><li>Cantidad</li><li>Vr. mano de obra</li><li>Vr. material</li></ol>
      <Campo etiqueta="Filas copiadas">
        <textarea rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} className="mono" placeholder={'Pisos\t2.1\tEnchape de piso en porcelanato\tm²\t60\t10000\t0'} />
      </Campo>
      {filas.length > 0 && (
        <div className="tabla-scroll vista-imp">
          <table className="tabla">
            <thead><tr><th>Capítulo</th><th>Descripción</th><th>Und</th><th className="n">Cantidad</th><th className="n">Vr. unitario</th><th className="n">Total</th></tr></thead>
            <tbody>{filas.slice(0, 50).map((f, i) => <tr key={i}><td>{f.capitulo}</td><td>{f.descripcion}</td><td>{f.unidad}</td><td className="n">{num(f.cantidad)}</td><td className="n">{pesos(f.vr_mano_obra + f.vr_material)}</td><td className="n">{pesos(f.cantidad * (f.vr_mano_obra + f.vr_material))}</td></tr>)}</tbody>
            <tfoot><tr><td colSpan={5}>Total de lo pegado</td><td className="n">{pesos(total)}</td></tr></tfoot>
          </table>
        </div>
      )}
      {malas.length > 0 && <Aviso tipo="error">No se pudieron leer las filas {malas.slice(0, 12).join(', ')}{malas.length > 12 ? '…' : ''}. Revisa que tengan al menos descripción, unidad y cantidad.</Aviso>}
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
