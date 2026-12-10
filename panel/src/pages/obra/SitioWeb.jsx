import { useState } from 'react';
import { db, publicarSitio } from '../../lib/api.js';
import { Link } from '../../lib/router.jsx';
import { Boton, Campo, Aviso, Interruptor } from '../../components/UI.jsx';
import { slugify } from '../../lib/formato.js';
import { URL_SITIO } from '../../lib/config.js';
import Icon from '../../components/Icon.jsx';

export default function SitioWeb({ d, recargar }) {
  const p = d.proyecto;
  const [f, setF] = useState({
    publico: p.publico, slug: p.slug || slugify(`${p.tipo} ${p.ciudad} ${p.nombre}`).slice(0, 60), resumen_publico: p.resumen_publico || '',
    alcance: (p.alcance || []).join(', '), destacado: p.destacado, duracion_txt: p.duracion_txt || '', publicar_cifras: p.publicar_cifras,
    testimonio: p.testimonio || '', testimonio_autor: p.testimonio_autor || '', camara: p.camara ? JSON.stringify(p.camara) : '',
  });
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const pub = d.medios.filter((m) => m.publico);
  const checks = [
    [pub.some((m) => m.etiqueta === 'antes' && m.tipo === 'foto'), 'Foto marcada como "Antes"'],
    [pub.some((m) => m.etiqueta === 'despues' && m.tipo === 'foto'), 'Foto marcada como "Después"'],
    [pub.some((m) => m.tipo === 'video' || m.tipo === 'splat'), 'Video o modelo 3D (opcional)'],
    [f.resumen_publico.trim().length >= 20, 'Resumen de al menos 20 caracteres'],
  ];

  async function guardar() {
    setMsg({ tipo: 'info', texto: '' });
    let camara = null;
    if (f.camara.trim()) { try { camara = JSON.parse(f.camara); } catch { return setMsg({ tipo: 'error', texto: 'La cámara 3D debe ser JSON válido, por ejemplo {"posicion":[0,0,4],"mirar":[0,0,0]}.' }); } }
    const slug = slugify(f.slug);
    if (f.publico && (!slug || f.resumen_publico.trim().length < 20)) return setMsg({ tipo: 'error', texto: 'Para publicar necesitas una dirección web y un resumen de al menos 20 caracteres.' });
    setOcupado(true);
    try {
      await db.actualizar('proyectos', p.id, {
        publico: f.publico, slug: slug || null, resumen_publico: f.resumen_publico.trim() || null,
        alcance: f.alcance.split(',').map((x) => x.trim()).filter(Boolean), destacado: f.destacado,
        duracion_txt: f.duracion_txt.trim() || null, publicar_cifras: f.publicar_cifras,
        testimonio: f.testimonio.trim() || null, testimonio_autor: f.testimonio_autor.trim() || null, camara,
      });
      await recargar();
      setMsg({ tipo: 'info', texto: 'Guardado. Pulsa "Publicar en el sitio" para que el cambio se vea en la web.' });
    } catch (e) { setMsg({ tipo: 'error', texto: e.message }); } finally { setOcupado(false); }
  }
  async function publicar() {
    setMsg({ tipo: 'info', texto: '' });
    try { await publicarSitio(); setMsg({ tipo: 'info', texto: 'Listo: el sitio se está actualizando. Los cambios se ven en 1 o 2 minutos.' }); }
    catch (e) { setMsg({ tipo: 'error', texto: e.message }); }
  }

  return (
    <div className="dos-col dos-col--inv">
      <section className="tarjeta">
        <h2>Portafolio del sitio web</h2>
        <p className="nota">Nada de esta obra aparece en la web hasta que actives "Mostrar en el sitio". La dirección y el nombre del cliente nunca se publican.</p>
        <div className="form-v">
          <Interruptor checked={f.publico} onChange={(v) => setF({ ...f, publico: v })} ayuda="Aparece en Proyectos del sitio público.">Mostrar en el sitio</Interruptor>
          <div className="form-2">
            <Campo etiqueta="Dirección web" ayuda={`${URL_SITIO || ''}/proyectos/${slugify(f.slug) || '…'}`}><input value={f.slug} onChange={set('slug')} maxLength={80} /></Campo>
            <Campo etiqueta="Duración" ayuda="Ej.: 6 semanas"><input value={f.duracion_txt} onChange={set('duracion_txt')} maxLength={60} /></Campo>
          </div>
          <Campo etiqueta="Resumen para el público"><textarea rows={3} value={f.resumen_publico} onChange={set('resumen_publico')} maxLength={600} placeholder="Qué se hizo, en pocas líneas y sin datos personales." /></Campo>
          <Campo etiqueta="Alcance" ayuda="Separado por comas: Enchape de piso, Baño completo, Pintura"><input value={f.alcance} onChange={set('alcance')} /></Campo>
          <Interruptor checked={f.destacado} onChange={(v) => setF({ ...f, destacado: v })} ayuda="Se muestra en la página de inicio.">Proyecto destacado</Interruptor>
          <Interruptor checked={f.publicar_cifras} onChange={(v) => setF({ ...f, publicar_cifras: v })} ayuda="Muestra presupuestado vs. ejecutado. Pide autorización al cliente.">Publicar cifras del presupuesto</Interruptor>
          <div className="form-2">
            <Campo etiqueta="Testimonio del cliente (opcional)"><textarea rows={3} value={f.testimonio} onChange={set('testimonio')} maxLength={800} /></Campo>
            <Campo etiqueta="Autor del testimonio" ayuda="Ej.: Laura P., Bogotá"><input value={f.testimonio_autor} onChange={set('testimonio_autor')} maxLength={120} /></Campo>
          </div>
          <Campo etiqueta="Cámara del visor 3D (avanzado, opcional)" ayuda='{"posicion":[0,0,4],"mirar":[0,0,0],"arriba":[0,-1,0]}'><input value={f.camara} onChange={set('camara')} className="mono" /></Campo>
          <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
          <div className="acciones">
            <Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Guardar</Boton>
            <Boton icono="mundo" onClick={publicar}>Publicar en el sitio</Boton>
          </div>
        </div>
      </section>
      <section className="tarjeta">
        <h2>Lista para publicar</h2>
        <ul className="checks">
          {checks.map(([ok, t]) => <li key={t} className={ok ? 'ok' : ''}><Icon name={ok ? 'check' : 'cerrar'} size={16} />{t}</li>)}
        </ul>
        <p className="nota">Marca fotos y videos para el sitio desde <Link to={`/obra/${d.id}/archivos`} className="enlace-b">Archivos</Link>, con el ícono del mundo.</p>
        {p.publico && p.slug && URL_SITIO && <a className="b b--linea b--ancho" href={`${URL_SITIO}/proyectos/${p.slug}`} target="_blank" rel="noopener noreferrer"><Icon name="mundo" size={16} />Ver en el sitio</a>}
      </section>
    </div>
  );
}
