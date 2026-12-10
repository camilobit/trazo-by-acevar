import { useState } from 'react';
import { rpc, db } from '../../lib/api.js';
import { Boton, Campo, Aviso, Insignia, Cargando, useDatos, useConfirmar } from '../../components/UI.jsx';
import { fecha } from '../../lib/formato.js';
import Icon from '../../components/Icon.jsx';

export default function Accesos({ d }) {
  const { cargando, datos, error: errCarga, recargar } = useDatos(() => rpc('accesos', { p_proyecto: d.id }), [d.id]);
  const [f, setF] = useState({ email: '', rol: 'cliente' });
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, dialogo] = useConfirmar();
  const enlace = window.location.origin;

  async function invitar(e) {
    e.preventDefault();
    setMsg({ tipo: 'info', texto: '' }); setOcupado(true);
    try {
      const r = await rpc('invitar', { p_proyecto: d.id, p_email: f.email, p_rol: f.rol });
      setMsg({ tipo: 'info', texto: r === 'vinculado'
        ? `${f.email} ya tenía cuenta y quedó con acceso. Puede entrar en ${enlace}.`
        : `Invitación guardada. Envíale el enlace ${enlace} y pídele que cree su cuenta con ${f.email}.` });
      setF({ ...f, email: '' });
      await recargar();
    } catch (e2) { setMsg({ tipo: 'error', texto: e2.message }); } finally { setOcupado(false); }
  }

  async function quitar(m) {
    if (!(await confirmar(`¿Quitar el acceso de ${m.email || 'esta persona'} a la obra?`, { boton: 'Quitar acceso', peligro: true }))) return;
    try { await db.borrarDonde('miembros', [['proyecto_id', d.id], ['user_id', m.user_id]]); await recargar(); } catch (e) { setMsg({ tipo: 'error', texto: e.message }); }
  }
  async function cancelar(i) {
    try { await db.borrar('invitaciones', i.id); await recargar(); } catch (e) { setMsg({ tipo: 'error', texto: e.message }); }
  }
  const mensajeWA = encodeURIComponent(`Hola, ya puedes seguir el avance de tu obra "${d.resumen.nombre}" aquí: ${enlace}\nCrea tu cuenta con este mismo correo.`);

  return (
    <div className="dos-col">
      <section className="tarjeta pegajosa">
        <h2>Dar acceso</h2>
        <form onSubmit={invitar} className="form-v">
          <Campo etiqueta="Correo"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} inputMode="email" required /></Campo>
          <Campo etiqueta="Rol">
            <select value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}>
              <option value="cliente">Cliente: ve avance, presupuesto, cortes, pagos y fotos</option>
              <option value="residente">Residente: registra avances, bitácora y fotos</option>
            </select>
          </Campo>
          <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
          <Boton tipo="tinta" type="submit" cargando={ocupado} icono="persona">Dar acceso</Boton>
        </form>
        <a className="b b--linea b--ancho" href={`https://wa.me/?text=${mensajeWA}`} target="_blank" rel="noopener noreferrer">Enviar el enlace por WhatsApp</a>
      </section>
      <section className="tarjeta">
        <h2>Personas con acceso</h2>
        <Aviso tipo="error">{errCarga}</Aviso>
        {cargando ? <Cargando /> : (
          <>
            {!datos.miembros.length ? <p className="nota">Nadie más tiene acceso todavía.</p> : (
              <ul className="personas">
                {datos.miembros.map((m) => (
                  <li key={m.user_id}>
                    <span className="lat__av"><Icon name="persona" size={16} /></span>
                    <div><b>{m.nombre || m.email}</b><small>{m.nombre ? m.email : ''}{m.telefono ? ` ${m.telefono}` : ''}</small></div>
                    <Insignia tono={m.rol === 'residente' ? 'alerta' : 'ok'}>{m.rol === 'residente' ? 'Residente' : 'Cliente'}</Insignia>
                    <button type="button" className="icono-b" aria-label={`Quitar acceso de ${m.email}`} onClick={() => quitar(m)}><Icon name="borrar" size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
            {datos.invitaciones.length > 0 && <>
              <h3 className="sub-t">Invitaciones pendientes</h3>
              <p className="nota">Se activan solas cuando la persona cree su cuenta con ese correo.</p>
              <ul className="personas">
                {datos.invitaciones.map((i) => (
                  <li key={i.id}>
                    <span className="lat__av"><Icon name="enlace" size={16} /></span>
                    <div><b>{i.email}</b><small>Invitado el {fecha(i.creado)}</small></div>
                    <Insignia>{i.rol === 'residente' ? 'Residente' : 'Cliente'}</Insignia>
                    <button type="button" className="icono-b" aria-label={`Cancelar invitación de ${i.email}`} onClick={() => cancelar(i)}><Icon name="cerrar" size={16} /></button>
                  </li>
                ))}
              </ul>
            </>}
          </>
        )}
      </section>
      {dialogo}
    </div>
  );
}
