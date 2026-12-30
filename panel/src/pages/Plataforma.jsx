import { useEffect, useState } from 'react';
import { rpc, publicarSitio } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Link } from '../lib/router.jsx';
import { Aviso, Boton, Campo, Cargando, Insignia, Modal, useConfirmar, useDatos } from '../components/UI.jsx';
import EnlaceInvitacion from '../components/EnlaceInvitacion.jsx';
import { MONEDAS, IDIOMAS, PAISES, fecha } from '../lib/formato.js';
import Icon from '../components/Icon.jsx';

// Solo el superadministrador. Ve empresas y conteos; nunca obras, clientes ni dinero.
export default function Plataforma() {
  const { refrescar } = useAuth();
  const { cargando, datos, error: errCarga, recargar } = useDatos(() => rpc('empresas_plataforma'), []);
  const [nueva, setNueva] = useState(false);
  const [enlace, setEnlace] = useState(null);
  const [error, setError] = useState('');
  const [confirmar, dialogo] = useConfirmar();

  async function estado(emp, nuevo) {
    const msg = nuevo === 'suspendida'
      ? `¿Suspender ${emp.nombre}? Su equipo y sus clientes dejan de ver todo de inmediato. Los datos se conservan.`
      : `¿Reactivar ${emp.nombre}?`;
    if (!(await confirmar(msg, { boton: nuevo === 'suspendida' ? 'Suspender' : 'Reactivar', peligro: nuevo === 'suspendida' }))) return;
    try { await rpc('cambiar_estado_empresa', { p_empresa: emp.id, p_estado: nuevo }); await recargar(); await refrescar(); } catch (er) { setError(er.message); }
  }
  async function reinvitar(emp) {
    const email = emp.invitacion_pendiente || window.prompt(`Correo del propietario de ${emp.nombre}`);
    if (!email) return;
    try { setEnlace({ inv: await rpc('reinvitar_propietario', { p_empresa: emp.id, p_email: email }), para: `administrar ${emp.nombre} como propietario` }); await recargar(); }
    catch (er) { setError(er.message); }
  }

  return (
    <div className="pag">
      <header className="pag__enc">
        <div><h1>Plataforma</h1><p>Empresas que usan Trazo. Desde aquí no se ven sus obras, clientes ni dinero.</p></div>
        <Boton tipo="flexo" icono="mas" onClick={() => setNueva(true)}>Nueva empresa</Boton>
      </header>
      <Aviso tipo="error" onCerrar={() => setError('')}>{error || errCarga}</Aviso>
      {cargando ? <Cargando /> : (
        <div className="tabla-scroll">
          <table className="tabla">
            <thead><tr><th>Empresa</th><th>Propietario</th><th>Estado</th><th className="n">Obras</th><th className="n">Personas</th><th aria-label="Acciones" /></tr></thead>
            <tbody>
              {datos.map((emp) => (
                <tr key={emp.id}>
                  <td>
                    <b>{emp.nombre}</b>{emp.es_sitio && <Insignia tono="ok">Sitio web</Insignia>}
                    <span className="sub">{PAISES[emp.pais]}, {emp.moneda}, desde {fecha(emp.creado)}</span>
                  </td>
                  <td>
                    {emp.propietarios.length ? emp.propietarios.join(', ')
                      : emp.invitacion_pendiente ? <span className="sub">Invitado: {emp.invitacion_pendiente}</span> : <span className="t-alerta">Sin propietario</span>}
                  </td>
                  <td>
                    <Insignia tono={emp.estado === 'activa' ? 'ok' : 'mal'}>{emp.estado === 'activa' ? 'Activa' : 'Suspendida'}</Insignia>
                    {emp.soporte_hasta && <span className="sub">Soporte abierto hasta {fecha(emp.soporte_hasta)}</span>}
                  </td>
                  <td className="n">{emp.obras}</td>
                  <td className="n">{emp.personas}</td>
                  <td className="acc-fila">
                    {emp.soporte_hasta && <Link to={`/e/${emp.id}`} className="b b--linea b--p"><Icon name="ojo" size={15} />Ver</Link>}
                    {!emp.propietarios.length && <Boton className="b--p" icono="enlace" onClick={() => reinvitar(emp)}>Enlace</Boton>}
                    {!emp.es_sitio && (emp.estado === 'activa'
                      ? <Boton className="b--p" onClick={() => estado(emp, 'suspendida')}>Suspender</Boton>
                      : <Boton className="b--p" onClick={() => estado(emp, 'activa')}>Reactivar</Boton>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="nota">Para ver los datos de una empresa y ayudarle, su propietario debe abrirte acceso de soporte desde su página Empresa. Es de solo lectura y queda registrado.</p>
      <AjustesSitio empresas={datos || []} onError={setError} />
      <NuevaEmpresa abierto={nueva} onCerrar={() => setNueva(false)}
        onCreada={async (r, nombre) => { await recargar(); await refrescar(); if (r.token) setEnlace({ inv: r, para: `administrar ${nombre} como propietario` }); }} />
      <Modal titulo="Enlace para el propietario" abierto={Boolean(enlace)} onCerrar={() => setEnlace(null)} ancho={560}>
        {enlace && <EnlaceInvitacion inv={enlace.inv} para={enlace.para} onCerrar={() => setEnlace(null)} />}
      </Modal>
      {dialogo}
    </div>
  );
}

function NuevaEmpresa({ abierto, onCerrar, onCreada }) {
  const [f, setF] = useState({ nombre: '', pais: 'CO', moneda: 'COP', idioma: 'es', email: '' });
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const set = (k) => (ev) => setF({ ...f, [k]: ev.target.value });
  const setPais = (ev) => { const pais = ev.target.value; setF({ ...f, pais, moneda: pais === 'US' ? 'USD' : 'COP', idioma: pais === 'US' ? 'en' : 'es' }); };

  async function crear() {
    setError(''); setOcupado(true);
    try {
      const r = await rpc('crear_empresa', { p_nombre: f.nombre, p_pais: f.pais, p_moneda: f.moneda, p_idioma: f.idioma, p_email_propietario: f.email });
      await onCreada(r, f.nombre.trim()); setF({ nombre: '', pais: 'CO', moneda: 'COP', idioma: 'es', email: '' }); onCerrar();
    } catch (er) { setError(er.message); } finally { setOcupado(false); }
  }
  return (
    <Modal titulo="Nueva empresa" abierto={abierto} onCerrar={onCerrar}
      pie={<><Boton onClick={onCerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={crear} cargando={ocupado}>Crear empresa</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Nombre de la constructora" ancho="full"><input value={f.nombre} onChange={set('nombre')} maxLength={120} /></Campo>
        <Campo etiqueta="País"><select value={f.pais} onChange={setPais}>{Object.entries(PAISES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
        <Campo etiqueta="Moneda por defecto"><select value={f.moneda} onChange={set('moneda')}>{Object.entries(MONEDAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
        <Campo etiqueta="Idioma por defecto"><select value={f.idioma} onChange={set('idioma')}>{Object.entries(IDIOMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
        <Campo etiqueta="Correo del propietario" ancho="full" ayuda="Recibirá un enlace de un solo uso. Si escribes tu propio correo, quedas tú como propietario.">
          <input type="email" value={f.email} onChange={set('email')} maxLength={160} />
        </Campo>
      </div>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}

function AjustesSitio({ empresas, onError }) {
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { rpc('ajustes_plataforma').then((r) => setF({ empresa_sitio: r?.empresa_sitio || '', deploy_hook: r?.deploy_hook || '' })).catch((er) => onError(er.message)); }, [onError]);
  if (!f) return null;

  async function guardar() {
    setMsg({ tipo: 'info', texto: '' }); setOcupado(true);
    try { await rpc('guardar_plataforma', { p_empresa_sitio: f.empresa_sitio || null, p_deploy_hook: f.deploy_hook }); setMsg({ tipo: 'info', texto: 'Guardado.' }); }
    catch (er) { setMsg({ tipo: 'error', texto: er.message }); } finally { setOcupado(false); }
  }
  async function probar() {
    setMsg({ tipo: 'info', texto: '' });
    try { await publicarSitio(); setMsg({ tipo: 'info', texto: 'Listo: Cloudflare está reconstruyendo el sitio. Los cambios se ven en 1 o 2 minutos.' }); }
    catch (er) { setMsg({ tipo: 'error', texto: er.message }); }
  }
  return (
    <section className="tarjeta">
      <h2>Sitio web trazo.acevargroup.com</h2>
      <p className="nota">Las obras públicas, las cifras y las solicitudes del sitio son de una sola empresa. Para el botón "Publicar en el sitio": en Cloudflare, proyecto del sitio, Configuración → Compilaciones → Enlaces de implementación.</p>
      <div className="form-v">
        <Campo etiqueta="Empresa del sitio">
          <select value={f.empresa_sitio} onChange={(ev) => setF({ ...f, empresa_sitio: ev.target.value })}>
            <option value="">Ninguna</option>
            {empresas.filter((x) => x.estado === 'activa').map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </Campo>
        <Campo etiqueta="Deploy Hook de Cloudflare" ayuda="Nadie más lo ve. Quien tenga esta URL puede recompilar el sitio.">
          <input value={f.deploy_hook} onChange={(ev) => setF({ ...f, deploy_hook: ev.target.value })} placeholder="https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/…" />
        </Campo>
        <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
        <div className="acciones">
          <Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Guardar</Boton>
          <Boton icono="mundo" onClick={probar} disabled={!f.deploy_hook}>Publicar ahora</Boton>
        </div>
      </div>
    </section>
  );
}
