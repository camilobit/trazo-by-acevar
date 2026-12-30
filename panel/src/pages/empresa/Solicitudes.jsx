import { useState } from 'react';
import { db } from '../../lib/api.js';
import { navegar } from '../../lib/router.jsx';
import { Cargando, Aviso, Vacio, Boton, Modal, Campo, Insignia, useDatos } from '../../components/UI.jsx';
import ProyectoForm from '../../components/ProyectoForm.jsx';
import { ESTADOS_SOLICITUD, fecha } from '../../lib/formato.js';
import Icon from '../../components/Icon.jsx';

const TONO = { nueva: 'alerta', contactada: 'neutro', visita: 'neutro', cotizada: 'neutro', ganada: 'ok', perdida: 'mal' };

export default function Solicitudes({ e }) {
  const [filtro, setFiltro] = useState('abiertas');
  const [nota, setNota] = useState(null);
  const [convertir, setConvertir] = useState(null);
  const [error, setError] = useState('');
  const { cargando, datos, error: errCarga, recargar } = useDatos(() => db.listar('solicitudes', { eq: [['empresa_id', e.id]], orden: 'creado', asc: false }), [e.id]);

  const lista = (datos || []).filter((s) => filtro === 'todas' || (filtro === 'abiertas' ? !['ganada', 'perdida'].includes(s.estado) : s.estado === filtro));

  async function cambiar(s, cambios) {
    setError('');
    try { await db.actualizar('solicitudes', s.id, cambios); await recargar(); } catch (e) { setError(e.message); }
  }

  return (
    <div className="pag">
      <header className="pag__enc"><div><h1>Solicitudes de visita</h1><p>Lo que llega desde el formulario del sitio web.</p></div></header>
      <div className="filtros">
        {[['abiertas', 'Abiertas'], ['nueva', 'Nuevas'], ['ganada', 'Ganadas'], ['perdida', 'Perdidas'], ['todas', 'Todas']].map(([k, t]) => (
          <button key={k} type="button" className={filtro === k ? 'on' : ''} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>
        ))}
      </div>
      <Aviso tipo="error" onCerrar={() => setError('')}>{error || errCarga}</Aviso>
      {cargando ? <Cargando /> : !lista.length ? <Vacio icono="bandeja" titulo="No hay solicitudes aquí">Cuando alguien pida una visita técnica desde el sitio, aparecerá en esta lista.</Vacio> : (
        <ul className="solicitudes">
          {lista.map((s) => (
            <li key={s.id} className="sol">
              <div className="sol__enc">
                <div>
                  <h2>{s.nombre}</h2>
                  <p className="sub">{fecha(s.creado)}, {s.ciudad}{s.servicio ? `, ${s.servicio}` : ''}</p>
                </div>
                <Insignia tono={TONO[s.estado]}>{ESTADOS_SOLICITUD[s.estado]}</Insignia>
              </div>
              {s.mensaje && <p className="sol__msg">{s.mensaje}</p>}
              {s.notas && <p className="sol__nota"><b>Notas:</b> {s.notas}</p>}
              <div className="sol__acc">
                <a className="b b--linea" href={`https://wa.me/${s.telefono.replace(/\D/g, '').replace(/^(?!57)(\d{10})$/, '57$1')}`} target="_blank" rel="noopener noreferrer">WhatsApp {s.telefono}</a>
                <select aria-label="Estado" value={s.estado} onChange={(e) => cambiar(s, { estado: e.target.value })}>
                  {Object.entries(ESTADOS_SOLICITUD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <Boton icono="editar" onClick={() => setNota({ s, texto: s.notas || '' })}>Notas</Boton>
                {s.proyecto_id
                  ? <Boton icono="obra" onClick={() => navegar(`/obra/${s.proyecto_id}`)}>Ver obra</Boton>
                  : <Boton tipo="tinta" icono="mas" onClick={() => setConvertir(s)}>Crear obra</Boton>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal titulo="Notas de seguimiento" abierto={Boolean(nota)} onCerrar={() => setNota(null)}
        pie={<><Boton onClick={() => setNota(null)}>Cancelar</Boton><Boton tipo="tinta" onClick={async () => { await cambiar(nota.s, { notas: nota.texto || null }); setNota(null); }}>Guardar</Boton></>}>
        <Campo etiqueta="Notas"><textarea rows={5} value={nota?.texto || ''} onChange={(e) => setNota({ ...nota, texto: e.target.value })} maxLength={2000} /></Campo>
      </Modal>
      <ProyectoForm abierto={Boolean(convertir)} empresa={e} onCerrar={() => setConvertir(null)}
        inicial={convertir ? { nombre: `${convertir.servicio || 'Obra'}: ${convertir.nombre}`, cliente_nombre: convertir.nombre, cliente_telefono: convertir.telefono, ciudad: convertir.ciudad, descripcion: convertir.mensaje || '' } : null}
        onGuardado={async (p) => { await cambiar(convertir, { proyecto_id: p.id, estado: 'ganada' }); navegar(`/obra/${p.id}/presupuesto`); }} />
      <p className="nota"><Icon name="alerta" size={14} /> Los datos de contacto son personales: úsalos solo para responder la solicitud.</p>
    </div>
  );
}
