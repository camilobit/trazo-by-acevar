import { useEffect, useState } from 'react';
import { Modal, Campo, Boton, Aviso } from './UI.jsx';
import { db } from '../lib/api.js';
import { ESTADOS, MODALIDADES, MONEDAS, IDIOMAS, hoyISO } from '../lib/formato.js';

const CIUDADES = ['Bogotá', 'Cajicá', 'Villavicencio', 'Ibagué', 'Miami', 'Orlando'];
const TIPOS = ['Remodelación', 'Remodelación integral', 'Construcción', 'Adecuación', 'Baño', 'Cocina', 'Supervisión'];
const BASE = { nombre: '', cliente_id: '', ciudad: '', direccion: '', tipo: 'Remodelación', modalidad: 'mano_obra', estado: 'cotizacion', moneda: '', idioma: '', fecha_inicio: '', fecha_fin_prevista: '', fecha_fin_real: '', area: '', descripcion: '' };
const NUEVO = '__nuevo__';

// Crear o editar los datos de una obra. `empresa` = { id, moneda, idioma } (al crear).
export default function ProyectoForm({ abierto, onCerrar, proyecto, inicial, empresa, onGuardado }) {
  const empresaId = proyecto?.empresa_id || empresa?.id;
  const [f, setF] = useState(BASE);
  const [cliente, setCliente] = useState({ nombre: '', email: '', telefono: '' });
  const [clientes, setClientes] = useState([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const src = proyecto || inicial || {};
    const v = Object.fromEntries(Object.keys(BASE).map((k) => [k, src[k] ?? BASE[k] ?? '']));
    if (!proyecto) { v.moneda = v.moneda || empresa?.moneda || 'COP'; v.idioma = v.idioma || empresa?.idioma || 'es'; }
    setF(v);
    setCliente({ nombre: inicial?.cliente_nombre || '', email: '', telefono: inicial?.cliente_telefono || '' });
    if (inicial?.cliente_nombre && !proyecto) setF((x) => ({ ...x, cliente_id: NUEVO }));
    setError('');
    db.listar('clientes', { select: 'id, nombre, email', eq: [['empresa_id', empresaId]], orden: 'nombre' }).then(setClientes).catch(() => setClientes([]));
    // Solo al abrir: así un cambio del panel de fondo no borra lo que se está escribiendo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const setC = (k) => (e) => setCliente((x) => ({ ...x, [k]: e.target.value }));

  async function guardar() {
    setError('');
    if (f.nombre.trim().length < 2) { setError('Escribe el nombre de la obra.'); return; }
    if (!f.ciudad.trim()) { setError('Escribe la ciudad.'); return; }
    if (f.fecha_inicio && f.fecha_fin_prevista && f.fecha_fin_prevista < f.fecha_inicio) { setError('La fecha de fin no puede ser anterior al inicio.'); return; }
    if (f.cliente_id === NUEVO && cliente.nombre.trim().length < 2) { setError('Escribe el nombre del cliente nuevo.'); return; }
    const fila = { ...f, nombre: f.nombre.trim(), ciudad: f.ciudad.trim() };
    for (const k of ['fecha_inicio', 'fecha_fin_prevista', 'fecha_fin_real', 'area', 'direccion', 'descripcion', 'cliente_id']) if (fila[k] === '') fila[k] = null;
    if (fila.area !== null) fila.area = Number(String(fila.area).replace(',', '.'));
    if (fila.estado === 'terminada' && !fila.fecha_fin_real) fila.fecha_fin_real = hoyISO();
    if (proyecto && fila.moneda === proyecto.moneda) delete fila.moneda;
    setOcupado(true);
    try {
      if (fila.cliente_id === NUEVO) {
        const c = await db.insertar('clientes', {
          empresa_id: empresaId, nombre: cliente.nombre.trim(), email: cliente.email.trim().toLowerCase() || null,
          telefono: cliente.telefono.trim() || null, ciudad: fila.ciudad,
        }, 'id');
        fila.cliente_id = c.id;
      }
      const r = proyecto ? (await db.actualizar('proyectos', proyecto.id, fila), { ...proyecto, ...fila })
        : await db.insertar('proyectos', { ...fila, id: crypto.randomUUID(), empresa_id: empresaId }, null);
      onGuardado?.(r);
      onCerrar();
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }

  return (
    <Modal titulo={proyecto ? 'Editar datos de la obra' : 'Nueva obra'} abierto={abierto} onCerrar={onCerrar} ancho={720}
      pie={<><Boton onClick={onCerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>{proyecto ? 'Guardar cambios' : 'Crear obra'}</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Nombre de la obra" ancho="full"><input value={f.nombre} onChange={set('nombre')} maxLength={160} placeholder="Ej.: Remodelación apartamento Chicó" /></Campo>
        <Campo etiqueta="Cliente" ayuda={f.cliente_id === NUEVO ? 'Se agrega a tu lista de clientes.' : undefined}>
          <select value={f.cliente_id || ''} onChange={set('cliente_id')}>
            <option value="">Sin cliente asignado</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.email ? ` (${c.email})` : ''}</option>)}
            <option value={NUEVO}>+ Cliente nuevo…</option>
          </select>
        </Campo>
        <Campo etiqueta="Ciudad">
          <input value={f.ciudad} onChange={set('ciudad')} list="ciudades" maxLength={60} />
          <datalist id="ciudades">{CIUDADES.map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
        {f.cliente_id === NUEVO && (
          <fieldset className="sub-form" aria-label="Cliente nuevo">
            <Campo etiqueta="Nombre del cliente"><input value={cliente.nombre} onChange={setC('nombre')} maxLength={160} /></Campo>
            <Campo etiqueta="Correo (opcional)" ayuda="Para darle acceso a su obra."><input type="email" value={cliente.email} onChange={setC('email')} maxLength={160} /></Campo>
            <Campo etiqueta="Celular (opcional)"><input value={cliente.telefono} onChange={setC('telefono')} maxLength={30} inputMode="tel" /></Campo>
          </fieldset>
        )}
        <Campo etiqueta="Dirección" ancho="full" ayuda="Solo la ven el equipo y el cliente; nunca se publica."><input value={f.direccion} onChange={set('direccion')} maxLength={200} /></Campo>
        <Campo etiqueta="Tipo">
          <input value={f.tipo} onChange={set('tipo')} list="tipos" maxLength={60} />
          <datalist id="tipos">{TIPOS.map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
        <Campo etiqueta="Modalidad">
          <select value={f.modalidad} onChange={set('modalidad')}>{Object.entries(MODALIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Campo>
        <Campo etiqueta="Moneda de la obra" ayuda={proyecto ? 'Solo cambia mientras la obra no tenga valores, pagos ni costos.' : 'Todos los valores de la obra van en esta moneda. No se convierte.'}>
          <select value={f.moneda} onChange={set('moneda')}>{Object.entries(MONEDAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Campo>
        <Campo etiqueta="Idioma para el cliente" ayuda="En el que el cliente verá su obra.">
          <select value={f.idioma} onChange={set('idioma')}>{Object.entries(IDIOMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Campo>
        <Campo etiqueta="Estado">
          <select value={f.estado} onChange={set('estado')}>{Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Campo>
        <Campo etiqueta="Área (m²)"><input value={f.area} onChange={set('area')} inputMode="decimal" /></Campo>
        <Campo etiqueta="Inicio"><input type="date" value={f.fecha_inicio || ''} onChange={set('fecha_inicio')} /></Campo>
        <Campo etiqueta="Fin previsto"><input type="date" value={f.fecha_fin_prevista || ''} onChange={set('fecha_fin_prevista')} /></Campo>
        {proyecto && <Campo etiqueta="Fin real"><input type="date" value={f.fecha_fin_real || ''} onChange={set('fecha_fin_real')} /></Campo>}
        <Campo etiqueta="Descripción y alcance" ancho="full"><textarea value={f.descripcion} onChange={set('descripcion')} maxLength={4000} rows={3} /></Campo>
      </div>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
