import { useState } from 'react';
import { rpc, db } from '../../lib/api.js';
import { Boton, Campo, Aviso, Insignia, Cargando, useDatos, useConfirmar } from '../../components/UI.jsx';
import { fecha } from '../../lib/formato.js';
import { enlaceInvitacion } from '../../lib/invitacion.js';
import Icon from '../../components/Icon.jsx';

// El enlace de invitación se muestra UNA vez: la base guarda solo su huella.
function EnlaceNuevo({ inv, obra, onCerrar }) {
  const enlace = enlaceInvitacion(inv.token);
  const [copiado, setCopiado] = useState(false);
  const texto = `Hola, te invito a seguir el avance de "${obra}" en Trazo by ACEVAR.\n1. Abre este enlace: ${enlace}\n2. Entra o crea tu cuenta con ${inv.email}.\nEl enlace es personal y vence el ${fecha(inv.expira)}.`;
  const copiar = async () => { try { await navigator.clipboard.writeText(enlace); setCopiado(true); } catch { setCopiado(false); } };
  return (
    <div className="enlace-inv" role="status">
      <b>Enlace para {inv.email}</b>
      <code>{enlace}</code>
      <div className="fila-b">
        <Boton onClick={copiar} icono="enlace">{copiado ? 'Copiado' : 'Copiar enlace'}</Boton>
        <a className="b b--tinta" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
        <Boton onClick={onCerrar}>Listo</Boton>
      </div>
      <p className="nota">Envíalo solo a esa persona. Funciona una vez, con una cuenta de ese correo, y vence en 14 días. Si se pierde, genera uno nuevo.</p>
    </div>
  );
}

export default function Accesos({ d }) {
  const { cargando, datos, error: errCarga, recargar } = useDatos(() => rpc('accesos', { p_proyecto: d.id }), [d.id]);
  const [f, setF] = useState({ email: '', rol: 'cliente' });
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [nuevo, setNuevo] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, dialogo] = useConfirmar();

  async function generar(email, rol) {
    setMsg({ tipo: 'info', texto: '' }); setOcupado(true);
    try {
      setNuevo(await rpc('invitar', { p_proyecto: d.id, p_email: email, p_rol: rol }));
      setF((x) => ({ ...x, email: '' }));
      await recargar();
    } catch (e) { setMsg({ tipo: 'error', texto: e.message }); } finally { setOcupado(false); }
  }

  async function quitar(m) {
    if (!(await confirmar(`¿Quitar el acceso de ${m.email || 'esta persona'} a la obra?`, { boton: 'Quitar acceso', peligro: true }))) return;
    try { await db.borrarDonde('miembros', [['proyecto_id', d.id], ['user_id', m.user_id]]); await recargar(); } catch (e) { setMsg({ tipo: 'error', texto: e.message }); }
  }
  async function cancelar(i) {
    try { await db.borrar('invitaciones', i.id); await recargar(); } catch (e) { setMsg({ tipo: 'error', texto: e.message }); }
  }

  return (
    <div className="dos-col">
      <section className="tarjeta pegajosa">
        <h2>Dar acceso</h2>
        {nuevo ? <EnlaceNuevo inv={nuevo} obra={d.resumen.nombre} onCerrar={() => setNuevo(null)} /> : (
          <form onSubmit={(e) => { e.preventDefault(); generar(f.email, f.rol); }} className="form-v">
            <Campo etiqueta="Correo de la persona"><input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} inputMode="email" required /></Campo>
            <Campo etiqueta="Rol">
              <select value={f.rol} onChange={(e) => setF({ ...f, rol: e.target.value })}>
                <option value="cliente">Cliente: ve avance, presupuesto, cortes, pagos y fotos</option>
                <option value="residente">Residente: registra avances, bitácora y fotos</option>
              </select>
            </Campo>
            <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
            <Boton tipo="tinta" type="submit" cargando={ocupado} icono="persona">Crear enlace de invitación</Boton>
            <p className="nota">Por seguridad, el acceso se activa solo con el enlace y con una cuenta de ese mismo correo.</p>
          </form>
        )}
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
              <ul className="personas">
                {datos.invitaciones.map((i) => (
                  <li key={i.id} className="con-accion">
                    <span className="lat__av"><Icon name="enlace" size={16} /></span>
                    <div><b>{i.email}</b><small>{!i.con_enlace ? 'Sin enlace: genera uno nuevo' : i.vencida ? `Venció el ${fecha(i.expira)}` : `Vence el ${fecha(i.expira)}`}</small></div>
                    <Insignia tono={!i.con_enlace || i.vencida ? 'alerta' : 'neutro'}>{i.rol === 'residente' ? 'Residente' : 'Cliente'}</Insignia>
                    <button type="button" className="b b--mini" disabled={ocupado} onClick={() => generar(i.email, i.rol)}>Nuevo enlace</button>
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
