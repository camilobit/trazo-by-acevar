import { useRef, useState } from 'react';
import { db, subirArchivo, borrarMedio } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Boton, Campo, Aviso, Vacio, Interruptor, Insignia, useConfirmar } from '../../components/UI.jsx';
import { Galeria } from '../../components/Medios.jsx';
import { fecha, hoyISO } from '../../lib/formato.js';
import Icon from '../../components/Icon.jsx';

export default function Bitacora({ d, recargar }) {
  const { sesion } = useAuth();
  const equipo = d.rol === 'admin' || d.rol === 'residente';
  const [f, setF] = useState({ fecha: hoyISO(), titulo: '', texto: '', visible_cliente: true });
  const [fotos, setFotos] = useState([]);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const input = useRef(null);
  const [confirmar, dialogo] = useConfirmar();

  async function publicar(e) {
    e.preventDefault();
    setError('');
    if (f.titulo.trim().length < 2) return setError('Escribe un título para el registro.');
    setOcupado(true);
    try {
      const b = await db.insertar('bitacora', { proyecto_id: d.id, fecha: f.fecha, titulo: f.titulo.trim(), texto: f.texto.trim() || null, visible_cliente: f.visible_cliente, autor: sesion.user.id });
      const errores = [];
      for (const file of fotos) {
        try { await subirArchivo(d.id, file, { bitacora_id: b.id, visible_cliente: f.visible_cliente }); } catch (e2) { errores.push(e2.message); }
      }
      if (errores.length) setError(`El registro se guardó, pero algunas fotos no subieron: ${errores.join(' ')}`);
      setF({ fecha: hoyISO(), titulo: '', texto: '', visible_cliente: true });
      setFotos([]); if (input.current) input.current.value = '';
      await recargar();
    } catch (e2) { setError(e2.message); } finally { setOcupado(false); }
  }

  const puedeEditar = (b) => d.rol === 'admin' || (d.rol === 'residente' && b.autor === sesion.user.id);
  async function borrar(b) {
    if (!(await confirmar(`¿Borrar el registro "${b.titulo}" y sus fotos?`, { boton: 'Borrar', peligro: true }))) return;
    try {
      for (const m of d.medios.filter((x) => x.bitacora_id === b.id)) await borrarMedio(m);
      await db.borrar('bitacora', b.id); await recargar();
    } catch (e) { setError(e.message); }
  }
  async function alternarVisible(b) {
    try {
      await db.actualizar('bitacora', b.id, { visible_cliente: !b.visible_cliente });
      for (const m of d.medios.filter((x) => x.bitacora_id === b.id)) await db.actualizar('medios', m.id, { visible_cliente: !b.visible_cliente });
      await recargar();
    } catch (e) { setError(e.message); }
  }

  return (
    <div className="dos-col">
      {equipo && (
        <section className="tarjeta pegajosa">
          <h2>Nuevo registro</h2>
          <form onSubmit={publicar} className="form-v">
            <div className="form-2">
              <Campo etiqueta="Fecha"><input type="date" value={f.fecha} max={hoyISO()} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></Campo>
              <Campo etiqueta="Título"><input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} maxLength={160} placeholder="Ej.: Fundida de placa" /></Campo>
            </div>
            <Campo etiqueta="Qué se hizo, novedades o pendientes"><textarea rows={4} value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} maxLength={4000} /></Campo>
            <Campo etiqueta="Fotos (opcional)" ayuda={fotos.length ? `${fotos.length} seleccionadas` : 'Puedes elegir varias.'}>
              <input ref={input} type="file" accept="image/*,video/*" multiple onChange={(e) => setFotos(Array.from(e.target.files || []))} />
            </Campo>
            <Interruptor checked={f.visible_cliente} onChange={(v) => setF({ ...f, visible_cliente: v })} ayuda="Apágalo para notas internas del equipo.">Visible para el cliente</Interruptor>
            <Aviso tipo="error">{error}</Aviso>
            <Boton tipo="flexo" type="submit" cargando={ocupado} icono="editar">Guardar registro</Boton>
          </form>
        </section>
      )}
      <section className="tarjeta">
        <h2>Bitácora de obra</h2>
        {!equipo && <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>}
        {!d.bitacora.length ? <Vacio icono="documento" titulo="Sin registros todavía">Aquí queda el día a día de la obra: lo que se hizo, las novedades y las fotos.</Vacio> : (
          <ol className="linea-t">
            {d.bitacora.map((b) => (
              <li key={b.id}>
                <time>{fecha(b.fecha)}</time>
                <div className="linea-t__c">
                  <div className="linea-t__enc">
                    <h3>{b.titulo}</h3>
                    <div className="acc-fila">
                      {!b.visible_cliente && equipo && <Insignia>Interno</Insignia>}
                      {d.rol === 'admin' && <button type="button" className="icono-b" aria-label={b.visible_cliente ? 'Ocultar al cliente' : 'Mostrar al cliente'} title={b.visible_cliente ? 'Ocultar al cliente' : 'Mostrar al cliente'} onClick={() => alternarVisible(b)}><Icon name={b.visible_cliente ? 'ojo' : 'ojoNo'} size={16} /></button>}
                      {puedeEditar(b) && <button type="button" className="icono-b" aria-label="Borrar registro" onClick={() => borrar(b)}><Icon name="borrar" size={16} /></button>}
                    </div>
                  </div>
                  {b.texto && <p>{b.texto}</p>}
                  <Galeria medios={d.medios.filter((m) => m.bitacora_id === b.id)} vacio="" />
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      {dialogo}
    </div>
  );
}
