import { useMemo, useState } from 'react';
import { db } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Boton, Campo, Aviso, Vacio, Insignia, useConfirmar } from '../../components/UI.jsx';
import { num, fecha, hoyISO, leerNumero, ESTADOS_CORTE } from '../../lib/formato.js';
import { agrupar } from '../../lib/calculos.js';
import Icon from '../../components/Icon.jsx';

export default function Avances({ d, recargar }) {
  const { sesion } = useAuth();
  const puedeRegistrar = d.rol === 'admin' || d.rol === 'residente';
  const [f, setF] = useState({ item_id: '', cantidad: '', fecha: hoyISO(), nota: '' });
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, dialogo] = useConfirmar();

  const items = useMemo(() => new Map(d.items.map((i) => [i.id, i])), [d.items]);
  const cortes = useMemo(() => new Map(d.cortes.map((c) => [c.id, c])), [d.cortes]);
  const sel = items.get(f.item_id);
  const cant = leerNumero(f.cantidad);
  const pendiente = sel ? Number(sel.cantidad) - Number(sel.ejecutado) : 0;
  const excede = sel && cant > 0 && cant > pendiente;
  const porDia = useMemo(() => agrupar(d.avances, 'fecha'), [d.avances]);

  async function registrar(e) {
    e.preventDefault();
    setError(''); setOk('');
    if (!sel) return setError('Elige la actividad.');
    if (!cant || Number.isNaN(cant)) return setError('Escribe la cantidad medida (usa negativo solo para corregir).');
    if (f.fecha > hoyISO()) return setError('La fecha no puede ser futura.');
    setOcupado(true);
    try {
      await db.insertar('avances', { item_id: sel.id, cantidad: cant, fecha: f.fecha, nota: f.nota.trim() || null, registrado_por: sesion.user.id });
      setOk(`Registrado: ${num(cant)} ${sel.unidad} de ${sel.descripcion}.`);
      setF({ ...f, cantidad: '', nota: '' });
      await recargar();
    } catch (e2) { setError(e2.message); } finally { setOcupado(false); }
  }

  const puedeBorrar = (a) => {
    const c = a.corte_id && cortes.get(a.corte_id);
    if (d.rol === 'admin') return !c || c.estado === 'borrador';
    return d.rol === 'residente' && !a.corte_id && a.registrado_por === sesion.user.id;
  };

  async function borrar(a) {
    const i = items.get(a.item_id);
    if (!(await confirmar(`¿Borrar el avance de ${num(a.cantidad)} ${i?.unidad || ''} de "${i?.descripcion}"?`, { boton: 'Borrar', peligro: true }))) return;
    try { await db.borrar('avances', a.id); await recargar(); } catch (e) { setError(e.message); }
  }

  return (
    <div className="dos-col">
      {puedeRegistrar && (
        <section className="tarjeta pegajosa">
          <h2>Registrar avance</h2>
          {!d.items.length ? <p className="nota">Primero hay que cargar el presupuesto.</p> : (
            <form onSubmit={registrar} className="form-v">
              <Campo etiqueta="Actividad">
                <select value={f.item_id} onChange={(e) => setF({ ...f, item_id: e.target.value })}>
                  <option value="">Elige…</option>
                  {agrupar(d.items, 'capitulo').map(([cap, its]) => (
                    <optgroup key={cap} label={cap}>{its.map((i) => <option key={i.id} value={i.id}>{i.descripcion} ({i.unidad})</option>)}</optgroup>
                  ))}
                </select>
              </Campo>
              {sel && <p className="nota">Presupuestado {num(sel.cantidad)} {sel.unidad}, ejecutado {num(sel.ejecutado)}, <b>pendiente {num(pendiente)} {sel.unidad}</b>.</p>}
              <div className="form-2">
                <Campo etiqueta={`Cantidad medida${sel ? ` (${sel.unidad})` : ''}`}><input value={f.cantidad} onChange={(e) => setF({ ...f, cantidad: e.target.value })} inputMode="decimal" /></Campo>
                <Campo etiqueta="Fecha"><input type="date" value={f.fecha} max={hoyISO()} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Campo>
              </div>
              {excede && <Aviso tipo="error">Con esta medición se supera lo presupuestado en {num(cant - pendiente)} {sel.unidad}. Si es correcto, regístrala y acuerda la mayor cantidad con el cliente.</Aviso>}
              <Campo etiqueta="Nota (opcional)"><input value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} maxLength={500} placeholder="Ej.: sala y comedor" /></Campo>
              <Aviso tipo="error">{error}</Aviso>
              <Aviso>{ok}</Aviso>
              <Boton tipo="flexo" type="submit" cargando={ocupado} icono="regla">Registrar medición</Boton>
            </form>
          )}
        </section>
      )}
      <section className="tarjeta">
        <h2>Mediciones registradas</h2>
        {!d.avances.length ? <Vacio icono="regla" titulo="Sin mediciones todavía">{puedeRegistrar ? 'Cada medición que registres suma al avance de la obra.' : 'Aquí verás cada medición de obra ejecutada.'}</Vacio> : (
          <div className="dias">
            {porDia.map(([dia, lista]) => (
              <div key={dia} className="dia">
                <h3>{fecha(dia)}</h3>
                <ul>
                  {lista.map((a) => {
                    const i = items.get(a.item_id);
                    const c = a.corte_id && cortes.get(a.corte_id);
                    return (
                      <li key={a.id}>
                        <div>
                          <b className={Number(a.cantidad) < 0 ? 't-mal' : ''}>{Number(a.cantidad) > 0 ? '+' : ''}{num(a.cantidad)} {i?.unidad}</b>
                          <span>{i?.descripcion || 'Ítem'}</span>
                          {a.nota && <small>{a.nota}</small>}
                        </div>
                        <div className="dia__der">
                          {c ? <Insignia tono={c.estado === 'borrador' ? 'neutro' : 'ok'}>Corte {c.numero}, {ESTADOS_CORTE[c.estado].toLowerCase()}</Insignia>
                            : a.corte_id ? <Insignia>En corte</Insignia> : d.rol !== 'residente' ? <Insignia tono="alerta">Sin cortar</Insignia> : null}
                          {puedeBorrar(a) && <button type="button" className="icono-b" aria-label="Borrar avance" onClick={() => borrar(a)}><Icon name="borrar" size={16} /></button>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
      {dialogo}
    </div>
  );
}
