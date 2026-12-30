import { useState } from 'react';
import { db, borrarMedio, cambiarPublico } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Boton, Aviso, useConfirmar } from '../../components/UI.jsx';
import { Subidor, EnlaceExterno, Galeria } from '../../components/Medios.jsx';
import Icon from '../../components/Icon.jsx';

const GRUPOS = [['foto', 'Fotos'], ['video', 'Videos'], ['splat', 'Modelos 3D'], ['documento', 'Documentos']];

export default function Archivos({ d, recargar }) {
  const { sesion } = useAuth();
  const admin = d.permisos.editar;
  const equipo = d.permisos.campo;
  const publica = d.permisos.publicar;
  const [enlace, setEnlace] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(null);
  const [confirmar, dialogo] = useConfirmar();

  async function hacer(m, fn) {
    setError(''); setOcupado(m.id);
    try { await fn(); await recargar(); } catch (e) { setError(e.message); } finally { setOcupado(null); }
  }

  const acciones = (m, url) => (
    <>
      {url && m.tipo !== 'foto' && <a className="icono-b" href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir o descargar"><Icon name="descargar" size={16} /></a>}
      {admin && <>
        <button type="button" className={`icono-b ${m.visible_cliente ? '' : 'apag'}`} disabled={ocupado === m.id} title={m.visible_cliente ? 'Visible para el cliente' : 'Oculto al cliente'} aria-label={m.visible_cliente ? 'Ocultar al cliente' : 'Mostrar al cliente'}
          onClick={() => hacer(m, () => db.actualizar('medios', m.id, { visible_cliente: !m.visible_cliente }))}><Icon name={m.visible_cliente ? 'ojo' : 'ojoNo'} size={16} /></button>
        {publica && (
        <button type="button" className={`icono-b ${m.publico ? 'on' : 'apag'}`} disabled={ocupado === m.id} title={m.publico ? 'Se muestra en el sitio web' : 'No se muestra en el sitio web'} aria-label={m.publico ? 'Quitar del sitio web' : 'Mostrar en el sitio web'}
          onClick={() => hacer(m, () => cambiarPublico(m, !m.publico))}><Icon name="mundo" size={16} /></button>
        )}
        <select aria-label="Etiqueta" value={m.etiqueta} disabled={ocupado === m.id} onChange={(e) => hacer(m, () => db.actualizar('medios', m.id, { etiqueta: e.target.value }))}>
          <option value="general">General</option><option value="antes">Antes</option><option value="despues">Después</option><option value="portada">Portada</option>
        </select>
      </>}
      {(admin || (equipo && m.subido_por === sesion.user.id)) && (
        <button type="button" className="icono-b" aria-label="Borrar archivo" disabled={ocupado === m.id}
          onClick={async () => { if (await confirmar(`¿Borrar "${m.titulo || 'este archivo'}"?`, { boton: 'Borrar', peligro: true })) hacer(m, () => borrarMedio(m)); }}><Icon name="borrar" size={16} /></button>
      )}
    </>
  );

  return (
    <div className="pila">
      {equipo && (
        <section className="tarjeta">
          <div className="tarjeta__enc">
            <h2>Subir archivos</h2>
            <Boton icono="enlace" onClick={() => setEnlace(true)}>Agregar enlace de video</Boton>
          </div>
          <Subidor proyectoId={d.id} esAdmin={publica} onListo={recargar} />
          {publica && <p className="nota">Para el sitio web usa las etiquetas <b>Antes</b> y <b>Después</b> (comparador), y <b>Portada</b> para la imagen principal. Videos grandes: súbelos a YouTube como "oculto" y agrega el enlace.</p>}
        </section>
      )}
      <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>
      {GRUPOS.map(([tipo, titulo]) => {
        const lista = d.medios.filter((m) => m.tipo === tipo);
        if (!lista.length && tipo !== 'foto') return null;
        return (
          <section key={tipo} className="tarjeta">
            <h2>{titulo} <span className="cuenta-n">{lista.length}</span></h2>
            <Galeria medios={lista} acciones={equipo ? acciones : (m, url) => url && m.tipo !== 'foto' ? <a className="icono-b" href={url} target="_blank" rel="noopener noreferrer" aria-label="Abrir o descargar"><Icon name="descargar" size={16} /></a> : null}
              vacio={equipo ? 'Sube las primeras fotos de la obra.' : 'El equipo aún no ha compartido fotos.'} />
          </section>
        );
      })}
      {equipo && <EnlaceExterno proyectoId={d.id} esAdmin={publica} abierto={enlace} onCerrar={() => setEnlace(false)} onListo={recargar} />}
      {dialogo}
    </div>
  );
}
