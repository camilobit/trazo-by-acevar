import { useEffect, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { Boton, Campo, Interruptor, Modal, Aviso } from './UI.jsx';
import { subirArchivo, db, enlacesDe } from '../lib/api.js';
import { LIMITE_MB } from '../lib/config.js';

const ICONO = { foto: 'foto', video: 'video', splat: 'cubo', documento: 'documento' };
const ETIQUETAS = { general: 'General', antes: 'Antes', despues: 'Después', portada: 'Portada' };

// Subir archivos (varios a la vez) a una obra.
export function Subidor({ proyectoId, esAdmin, bitacoraId, onListo, compacto }) {
  const input = useRef(null);
  const [cola, setCola] = useState([]);
  const [opc, setOpc] = useState({ etiqueta: 'general', visible_cliente: true, publico: false });
  const [error, setError] = useState('');
  const [arrastrando, setArrastrando] = useState(false);

  async function subir(files) {
    setError('');
    const lista = Array.from(files);
    if (!lista.length) return;
    setCola(lista.map((f) => ({ nombre: f.name, estado: 'subiendo' })));
    const errores = [];
    for (let i = 0; i < lista.length; i++) {
      try {
        await subirArchivo(proyectoId, lista[i], {
          etiqueta: opc.etiqueta, visible_cliente: opc.visible_cliente,
          publico: esAdmin && opc.publico, ...(bitacoraId ? { bitacora_id: bitacoraId } : {}),
        });
        setCola((c) => c.map((x, j) => (j === i ? { ...x, estado: 'listo' } : x)));
      } catch (e) {
        errores.push(e.message);
        setCola((c) => c.map((x, j) => (j === i ? { ...x, estado: 'error' } : x)));
      }
    }
    if (errores.length) setError(errores.join(' '));
    if (input.current) input.current.value = '';
    onListo?.();
    setTimeout(() => setCola([]), 2500);
  }

  return (
    <div className={`subidor ${compacto ? 'subidor--c' : ''}`}>
      {!compacto && (
        <div className="subidor__opc">
          <Campo etiqueta="Etiqueta">
            <select value={opc.etiqueta} onChange={(e) => setOpc({ ...opc, etiqueta: e.target.value })}>
              {Object.entries(ETIQUETAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Campo>
          <Interruptor checked={opc.visible_cliente} onChange={(v) => setOpc({ ...opc, visible_cliente: v })} ayuda="El cliente lo verá en su panel">Visible para el cliente</Interruptor>
          {esAdmin && <Interruptor checked={opc.publico} onChange={(v) => setOpc({ ...opc, publico: v })} ayuda="Aparece en el sitio al publicar">Mostrar en el sitio web</Interruptor>}
        </div>
      )}
      <div
        className={`subidor__zona ${arrastrando ? 'on' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); subir(e.dataTransfer.files); }}
      >
        <Icon name="subir" size={24} />
        <p><b>Arrastra fotos, videos o documentos</b> o <button type="button" className="enlace-b" onClick={() => input.current?.click()}>elígelos</button></p>
        <small>Las fotos se reducen automáticamente. Máximo {LIMITE_MB} MB por archivo.</small>
        <input ref={input} type="file" multiple hidden accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.dwg,.ply,.splat,.ksplat"
          onChange={(e) => subir(e.target.files)} />
      </div>
      {cola.length > 0 && (
        <ul className="subidor__cola">
          {cola.map((c, i) => <li key={i} className={`est-${c.estado}`}>{c.nombre}<span>{c.estado === 'subiendo' ? 'Subiendo…' : c.estado === 'listo' ? 'Listo' : 'Error'}</span></li>)}
        </ul>
      )}
      <Aviso tipo="error" onCerrar={() => setError('')}>{error}</Aviso>
    </div>
  );
}

// Agregar un video o modelo alojado fuera (YouTube, Vimeo, R2…).
export function EnlaceExterno({ proyectoId, esAdmin, abierto, onCerrar, onListo }) {
  const [f, setF] = useState({ url: '', tipo: 'video', titulo: '', visible_cliente: true, publico: false });
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function guardar() {
    setError('');
    if (!/^https:\/\//.test(f.url.trim())) { setError('El enlace debe empezar por https://'); return; }
    setOcupado(true);
    try {
      await db.insertar('medios', { proyecto_id: proyectoId, tipo: f.tipo, url_externa: f.url.trim(), titulo: f.titulo || null, visible_cliente: f.visible_cliente, publico: esAdmin && f.publico });
      setF({ url: '', tipo: 'video', titulo: '', visible_cliente: true, publico: false });
      onListo?.(); onCerrar();
    } catch (e) { setError(e.message); } finally { setOcupado(false); }
  }
  return (
    <Modal titulo="Agregar enlace" abierto={abierto} onCerrar={onCerrar}
      pie={<><Boton onClick={onCerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Agregar</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Enlace" ayuda="YouTube (puede ser oculto), Vimeo o la URL pública de un archivo." ancho="full">
          <input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" inputMode="url" />
        </Campo>
        <Campo etiqueta="Tipo">
          <select value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}>
            <option value="video">Video</option><option value="splat">Modelo 3D</option><option value="foto">Foto</option><option value="documento">Documento</option>
          </select>
        </Campo>
        <Campo etiqueta="Título"><input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} maxLength={160} /></Campo>
        <Interruptor checked={f.visible_cliente} onChange={(v) => setF({ ...f, visible_cliente: v })}>Visible para el cliente</Interruptor>
        {esAdmin && <Interruptor checked={f.publico} onChange={(v) => setF({ ...f, publico: v })}>Mostrar en el sitio web</Interruptor>}
      </div>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}

export function idYoutube(url) {
  const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

// Cuadrícula de archivos con visor. `acciones(m)` permite botones extra por archivo.
export function Galeria({ medios, acciones, vacio = 'Aún no hay archivos.' }) {
  const [urls, setUrls] = useState({});
  const [ver, setVer] = useState(null);
  const firma = medios.map((m) => m.id).join(',');
  useEffect(() => {
    let vivo = true;
    if (medios.length) enlacesDe(medios).then((u) => vivo && setUrls(u)).catch(() => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma]);

  if (!medios.length) return <p className="nota">{vacio}</p>;
  return (
    <>
      <ul className="galeria-p">
        {medios.map((m) => {
          const u = urls[m.id];
          const yt = m.tipo === 'video' && idYoutube(m.url_externa);
          return (
            <li key={m.id} className="med">
              <button type="button" className="med__vista" onClick={() => (m.tipo === 'foto' || m.tipo === 'video') ? setVer(m) : u && window.open(u, '_blank', 'noopener')} aria-label={`Abrir ${m.titulo || m.tipo}`}>
                {m.tipo === 'foto' && u ? <img src={u} alt="" loading="lazy" />
                  : yt ? <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" loading="lazy" />
                  : <span className="med__ico"><Icon name={ICONO[m.tipo]} size={28} /></span>}
                {m.tipo === 'video' && <span className="med__play"><Icon name="video" size={16} /></span>}
              </button>
              <div className="med__info">
                <span className="med__t" title={m.titulo || ''}>{m.titulo || ETIQUETAS[m.etiqueta]}</span>
                <span className="med__tags">
                  {m.etiqueta !== 'general' && <em>{ETIQUETAS[m.etiqueta]}</em>}
                  {m.publico && <em className="pub">Sitio web</em>}
                  {m.visible_cliente === false && <em className="priv">Interno</em>}
                </span>
              </div>
              {acciones && <div className="med__acc">{acciones(m, u)}</div>}
            </li>
          );
        })}
      </ul>
      <Modal titulo={ver?.titulo || 'Archivo'} abierto={Boolean(ver)} onCerrar={() => setVer(null)} ancho={1000}>
        {ver && (ver.tipo === 'foto'
          ? <img src={urls[ver.id]} alt={ver.titulo || ''} className="visor-img" />
          : idYoutube(ver.url_externa)
            ? <div className="visor-vid"><iframe src={`https://www.youtube-nocookie.com/embed/${idYoutube(ver.url_externa)}`} title={ver.titulo || 'Video'} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></div>
            : <video src={urls[ver.id]} controls playsInline className="visor-img" />)}
      </Modal>
    </>
  );
}
