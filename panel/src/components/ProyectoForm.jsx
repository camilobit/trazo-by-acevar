import { useEffect, useState } from 'react';
import { Modal, Campo, Boton, Aviso } from './UI.jsx';
import { db } from '../lib/api.js';
import { ESTADOS, MODALIDADES, hoyISO } from '../lib/formato.js';

const CIUDADES = ['Bogotá', 'Cajicá', 'Villavicencio', 'Ibagué'];
const TIPOS = ['Remodelación', 'Remodelación integral', 'Construcción', 'Adecuación', 'Baño', 'Cocina', 'Supervisión'];
const BASE = { nombre: '', cliente_nombre: '', ciudad: 'Bogotá', direccion: '', tipo: 'Remodelación', modalidad: 'mano_obra', estado: 'cotizacion', fecha_inicio: '', fecha_fin_prevista: '', fecha_fin_real: '', area: '', descripcion: '' };

// Crear o editar los datos de una obra.
export default function ProyectoForm({ abierto, onCerrar, proyecto, inicial, onGuardado }) {
  const [f, setF] = useState(BASE);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const src = proyecto || inicial || {};
    setF(Object.fromEntries(Object.keys(BASE).map((k) => [k, src[k] ?? BASE[k] ?? ''])));
    setError('');
  }, [abierto, proyecto, inicial]);

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function guardar() {
    setError('');
    if (f.nombre.trim().length < 2) { setError('Escribe el nombre de la obra.'); return; }
    if (f.fecha_inicio && f.fecha_fin_prevista && f.fecha_fin_prevista < f.fecha_inicio) { setError('La fecha de fin no puede ser anterior al inicio.'); return; }
    const fila = { ...f, nombre: f.nombre.trim() };
    for (const k of ['fecha_inicio', 'fecha_fin_prevista', 'fecha_fin_real', 'area', 'direccion', 'cliente_nombre', 'descripcion']) if (fila[k] === '') fila[k] = null;
    if (fila.area !== null) fila.area = Number(String(fila.area).replace(',', '.'));
    if (fila.estado === 'terminada' && !fila.fecha_fin_real) fila.fecha_fin_real = hoyISO();
    setOcupado(true);
    try {
      const r = proyecto ? (await db.actualizar('proyectos', proyecto.id, fila), { ...proyecto, ...fila }) : await db.insertar('proyectos', fila);
      onGuardado?.(r);
      onCerrar();
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }

  return (
    <Modal titulo={proyecto ? 'Editar datos de la obra' : 'Nueva obra'} abierto={abierto} onCerrar={onCerrar} ancho={720}
      pie={<><Boton onClick={onCerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>{proyecto ? 'Guardar cambios' : 'Crear obra'}</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Nombre de la obra" ancho="full"><input value={f.nombre} onChange={set('nombre')} maxLength={160} placeholder="Ej.: Remodelación apartamento Chicó" /></Campo>
        <Campo etiqueta="Cliente"><input value={f.cliente_nombre} onChange={set('cliente_nombre')} maxLength={160} /></Campo>
        <Campo etiqueta="Ciudad">
          <input value={f.ciudad} onChange={set('ciudad')} list="ciudades" maxLength={60} />
          <datalist id="ciudades">{CIUDADES.map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
        <Campo etiqueta="Dirección" ancho="full" ayuda="Solo la ven tú y el equipo; nunca se publica."><input value={f.direccion} onChange={set('direccion')} maxLength={200} /></Campo>
        <Campo etiqueta="Tipo">
          <input value={f.tipo} onChange={set('tipo')} list="tipos" maxLength={60} />
          <datalist id="tipos">{TIPOS.map((c) => <option key={c} value={c} />)}</datalist>
        </Campo>
        <Campo etiqueta="Modalidad">
          <select value={f.modalidad} onChange={set('modalidad')}>{Object.entries(MODALIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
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
