import { useState } from 'react';
import { rpc } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Aviso, Boton, Campo, Cargando, Insignia, Modal, useConfirmar, useDatos } from '../../components/UI.jsx';
import EnlaceInvitacion from '../../components/EnlaceInvitacion.jsx';
import { ROLES, ROLES_AYUDA, ESTADOS, fecha } from '../../lib/formato.js';
import Icon from '../../components/Icon.jsx';

const CON_MFA = ['propietario', 'administrador', 'contabilidad'];
const CON_OBRAS = ['director', 'residente'];

export default function Equipo({ e }) {
  const { sesion } = useAuth();
  const soyProp = e.rol === 'propietario';
  const rolesInvitables = Object.keys(ROLES_AYUDA).filter((r) => soyProp || r !== 'propietario');
  const { cargando, datos, error: errCarga, recargar } = useDatos(() => rpc('equipo', { p_empresa: e.id }), [e.id]);
  const [f, setF] = useState({ email: '', rol: 'residente' });
  const [nuevo, setNuevo] = useState(null);
  const [asignar, setAsignar] = useState(null);
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, dialogo] = useConfirmar();
  const fallo = (er) => setMsg({ tipo: 'error', texto: er.message });

  async function invitar(email, rol) {
    setMsg({ tipo: 'info', texto: '' }); setOcupado(true);
    try { setNuevo(await rpc('invitar_equipo', { p_empresa: e.id, p_email: email, p_rol: rol })); setF((x) => ({ ...x, email: '' })); await recargar(); }
    catch (er) { fallo(er); } finally { setOcupado(false); }
  }
  async function cambiarRol(m, rol) {
    if (rol === m.rol) return;
    const extra = CON_OBRAS.includes(m.rol) && !CON_OBRAS.includes(rol) ? ' Perderá sus asignaciones de obra.' : '';
    if (!(await confirmar(`¿Cambiar a ${m.nombre || m.email} de ${ROLES[m.rol]} a ${ROLES[rol]}?${extra}`, { boton: 'Cambiar rol' }))) return;
    try { await rpc('cambiar_rol', { p_empresa: e.id, p_user: m.user_id, p_rol: rol }); await recargar(); } catch (er) { fallo(er); }
  }
  async function quitar(m) {
    if (!(await confirmar(`¿Quitar a ${m.nombre || m.email} del equipo? Pierde el acceso a todas las obras de ${e.nombre} de inmediato.`, { boton: 'Quitar del equipo', peligro: true }))) return;
    try { await rpc('quitar_miembro', { p_empresa: e.id, p_user: m.user_id }); await recargar(); } catch (er) { fallo(er); }
  }
  async function cancelar(i) {
    try { await rpc('cancelar_invitacion', { p_id: i.id }); await recargar(); } catch (er) { fallo(er); }
  }

  const sinMfa = (datos?.miembros || []).filter((m) => CON_MFA.includes(m.rol) && !m.mfa);
  return (
    <div className="pag">
      <header className="pag__enc"><div><h1>Equipo</h1><p>Quién trabaja en {e.nombre} y qué puede hacer cada persona.</p></div></header>
      <div className="dos-col">
        <section className="tarjeta pegajosa">
          <h2>Invitar a alguien</h2>
          {nuevo ? <EnlaceInvitacion inv={nuevo} para={`unirte al equipo de ${e.nombre} como ${ROLES[nuevo.rol].toLowerCase()}`} onCerrar={() => setNuevo(null)} /> : (
            <form className="form-v" onSubmit={(ev) => { ev.preventDefault(); invitar(f.email, f.rol); }}>
              <Campo etiqueta="Correo"><input type="email" value={f.email} onChange={(ev) => setF({ ...f, email: ev.target.value })} required inputMode="email" /></Campo>
              <Campo etiqueta="Rol" ayuda={ROLES_AYUDA[f.rol]}>
                <select value={f.rol} onChange={(ev) => setF({ ...f, rol: ev.target.value })}>
                  {rolesInvitables.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
                </select>
              </Campo>
              {CON_MFA.includes(f.rol) && <p className="nota"><Icon name="escudo" size={14} /> Este rol tendrá que activar la verificación en dos pasos al entrar.</p>}
              <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
              <Boton tipo="tinta" type="submit" cargando={ocupado} icono="persona">Crear enlace de invitación</Boton>
            </form>
          )}
        </section>
        <section className="tarjeta">
          <h2>Personas</h2>
          {sinMfa.length > 0 && <Aviso tipo="error">{sinMfa.map((m) => m.nombre || m.email).join(', ')} {sinMfa.length === 1 ? 'aún no activa la verificación en dos pasos: no verá' : 'aún no activan la verificación en dos pasos: no verán'} datos hasta hacerlo.</Aviso>}
          {cargando ? <Cargando /> : errCarga ? <Aviso tipo="error">{errCarga}</Aviso> : (
            <>
              <ul className="personas personas--equipo">
                {datos.miembros.map((m) => {
                  const yo = m.user_id === sesion.user.id;
                  const editable = soyProp || m.rol !== 'propietario';
                  return (
                    <li key={m.user_id}>
                      <span className="lat__av"><Icon name="persona" size={16} /></span>
                      <div>
                        <b>{m.nombre || m.email}{yo ? ' (tú)' : ''}</b>
                        <small>{m.nombre ? m.email : ''}{CON_OBRAS.includes(m.rol) ? `${m.nombre ? ', ' : ''}${m.obras.length} ${m.obras.length === 1 ? 'obra asignada' : 'obras asignadas'}` : ''}</small>
                      </div>
                      {CON_MFA.includes(m.rol) && <Insignia tono={m.mfa ? 'ok' : 'alerta'}>{m.mfa ? 'Doble factor' : 'Sin doble factor'}</Insignia>}
                      <select aria-label={`Rol de ${m.email}`} value={m.rol} disabled={!editable} onChange={(ev) => cambiarRol(m, ev.target.value)}>
                        {Object.keys(ROLES_AYUDA).filter((r) => soyProp || r !== 'propietario' || m.rol === 'propietario').map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
                      </select>
                      {CON_OBRAS.includes(m.rol) && <Boton className="b--p" onClick={() => setAsignar(m.user_id)}>Obras</Boton>}
                      {editable && !yo && <button type="button" className="icono-b" aria-label={`Quitar a ${m.email}`} onClick={() => quitar(m)}><Icon name="borrar" size={16} /></button>}
                    </li>
                  );
                })}
              </ul>
              {datos.invitaciones.length > 0 && <>
                <h3 className="sub-t">Invitaciones pendientes</h3>
                <ul className="personas">
                  {datos.invitaciones.map((i) => (
                    <li key={i.id} className="con-accion">
                      <span className="lat__av"><Icon name="enlace" size={16} /></span>
                      <div><b>{i.email}</b><small>{i.vencida ? `Venció el ${fecha(i.expira)}` : `Vence el ${fecha(i.expira)}`}</small></div>
                      <Insignia tono={i.vencida ? 'alerta' : 'neutro'}>{ROLES[i.rol]}</Insignia>
                      {(soyProp || i.rol !== 'propietario') && <button type="button" className="b b--mini" disabled={ocupado} onClick={() => invitar(i.email, i.rol)}>Nuevo enlace</button>}
                      <button type="button" className="icono-b" aria-label={`Cancelar invitación de ${i.email}`} onClick={() => cancelar(i)}><Icon name="cerrar" size={16} /></button>
                    </li>
                  ))}
                </ul>
              </>}
            </>
          )}
        </section>
      </div>
      <section className="tarjeta">
        <h2>Qué puede hacer cada rol</h2>
        <div className="tabla-scroll">
          <table className="tabla tabla--roles">
            <thead><tr><th /><th>Propietario</th><th>Administrador</th><th>Director</th><th>Residente</th><th>Contabilidad</th><th>Cliente</th></tr></thead>
            <tbody>
              {[
                ['Obras que ve', 'Todas', 'Todas', 'Asignadas', 'Asignadas', 'Todas', 'Las suyas'],
                ['Registrar avances, bitácora y fotos', '✓', '✓', '✓', '✓', '', ''],
                ['Ver precios, cortes y pagos', '✓', '✓', '✓', '', '✓', '✓'],
                ['Editar presupuesto y aprobar cortes', '✓', '✓', '✓', '', '', ''],
                ['Registrar pagos del cliente', '✓', '✓', '', '', '✓', ''],
                ['Ver y registrar costos', '✓', '✓', '✓', '', '✓', ''],
                ['Anular pagos y costos', '✓', '✓', '', '', '✓', ''],
                ['Dar acceso a clientes', '✓', '✓', '✓', '', '', ''],
                ['Gestionar el equipo', '✓', '✓ (no propietarios)', '', '', '', ''],
                ['Verificación en dos pasos', 'Obligatoria', 'Obligatoria', 'Opcional', 'Opcional', 'Obligatoria', 'Opcional'],
              ].map(([t, ...c]) => <tr key={t}><td>{t}</td>{c.map((v, i) => <td key={i} className="c">{v}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <AsignarObras m={asignar ? datos?.miembros.find((x) => x.user_id === asignar) : null} obras={datos?.obras || []} empresa={e} onCerrar={() => setAsignar(null)} onListo={recargar} />
      {dialogo}
    </div>
  );
}

function AsignarObras({ m, obras, empresa, onCerrar, onListo }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState('');
  if (!m) return null;
  async function cambiar(o, si) {
    setError(''); setOcupado(o.id);
    try { await rpc('asignar_obra', { p_proyecto: o.id, p_user: m.user_id, p_asignar: si }); await onListo(); }
    catch (er) { setError(er.message); } finally { setOcupado(''); }
  }
  return (
    <Modal titulo={`Obras de ${m.nombre || m.email}`} abierto onCerrar={onCerrar} ancho={560} pie={<Boton tipo="tinta" onClick={onCerrar}>Listo</Boton>}>
      <p className="nota">{ROLES[m.rol]} en {empresa.nombre}. Solo verá las obras que marques.</p>
      {!obras.length ? <p className="nota">La empresa aún no tiene obras.</p> : (
        <ul className="lista-check">
          {obras.map((o) => {
            const si = m.obras.includes(o.id);
            return (
              <li key={o.id}>
                <label>
                  <input type="checkbox" checked={si} disabled={ocupado === o.id} onChange={(ev) => cambiar(o, ev.target.checked)} />
                  <span><b>{o.nombre}</b><small>{o.codigo}, {ESTADOS[o.estado]}</small></span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
