import { useState } from 'react';
import { rpc } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { factoresVerificados, nivelActual, quitar } from '../lib/mfa.js';
import { Inscribir } from '../components/DosPasos.jsx';
import { Aviso, Boton, Campo, Cargando, Insignia, useConfirmar, useDatos } from '../components/UI.jsx';
import { IDIOMAS } from '../lib/formato.js';

export default function Cuenta() {
  const { perfil, sesion, mfaRequerido, refrescar } = useAuth();
  const [f, setF] = useState({ nombre: perfil?.nombre || '', telefono: perfil?.telefono || '', idioma: perfil?.idioma || 'es' });
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [activando, setActivando] = useState(false);
  const [confirmar, dialogo] = useConfirmar();
  const seg = useDatos(async () => ({ factores: await factoresVerificados(), nivel: await nivelActual() }), []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function guardar(e) {
    e.preventDefault(); setMsg({ tipo: 'info', texto: '' }); setOcupado(true);
    try { await rpc('guardar_perfil', { p_nombre: f.nombre, p_telefono: f.telefono, p_idioma: f.idioma }); await refrescar(); setMsg({ tipo: 'info', texto: 'Guardado.' }); }
    catch (er) { setMsg({ tipo: 'error', texto: er.message }); } finally { setOcupado(false); }
  }
  async function desactivar(fac) {
    const aviso = mfaRequerido
      ? 'Tu rol exige la verificación en dos pasos: si la quitas, al volver a entrar tendrás que activarla otra vez antes de ver cualquier dato. ¿Continuar?'
      : '¿Quitar la verificación en dos pasos de tu cuenta?';
    if (!(await confirmar(aviso, { boton: 'Quitar', peligro: true }))) return;
    try { await quitar(fac.id); await seg.recargar(); } catch (er) { setMsg({ tipo: 'error', texto: er.message }); }
  }

  return (
    <div className="pag pag--angosta">
      <header className="pag__enc"><div><h1>Mi cuenta</h1><p>{sesion?.user?.email}</p></div></header>
      <section className="tarjeta">
        <h2>Tus datos</h2>
        <form className="form-v" onSubmit={guardar}>
          <div className="form-2">
            <Campo etiqueta="Nombre"><input value={f.nombre} onChange={set('nombre')} maxLength={120} /></Campo>
            <Campo etiqueta="Celular"><input value={f.telefono} onChange={set('telefono')} maxLength={20} inputMode="tel" /></Campo>
          </div>
          <Campo etiqueta="Idioma preferido" ayuda="El panel del equipo está en español. El inglés llega con la vista del cliente.">
            <select value={f.idioma} onChange={set('idioma')}>{Object.entries(IDIOMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Campo>
          <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
          <div className="acciones"><Boton tipo="tinta" type="submit" cargando={ocupado}>Guardar</Boton></div>
        </form>
      </section>
      <section className="tarjeta">
        <div className="tarjeta__enc">
          <h2>Verificación en dos pasos</h2>
          {seg.datos && (seg.datos.factores.length ? <Insignia tono="ok">Activa</Insignia> : <Insignia tono="alerta">Sin activar</Insignia>)}
        </div>
        {seg.cargando ? <Cargando /> : activando ? (
          <Inscribir onListo={async () => { setActivando(false); await seg.recargar(); await refrescar(); }} onCancelar={() => setActivando(false)} />
        ) : seg.datos?.factores.length ? (
          <>
            <p>Cada vez que entres te pediremos el código de 6 dígitos de tu app.</p>
            <p className="nota">Sesión actual: {seg.datos.nivel === 'aal2' ? 'verificada con código' : 'solo contraseña'}.</p>
            <div className="acciones">{seg.datos.factores.map((x) => <Boton key={x.id} tipo="peligro" onClick={() => desactivar(x)}>Quitar {x.friendly_name || 'app'}</Boton>)}</div>
          </>
        ) : (
          <>
            <p>{mfaRequerido ? 'Tu rol la exige.' : 'Es opcional para tu rol, pero protege tu cuenta si alguien consigue tu contraseña.'}</p>
            <div className="acciones"><Boton tipo="tinta" onClick={() => setActivando(true)}>Activar ahora</Boton></div>
          </>
        )}
      </section>
      {dialogo}
    </div>
  );
}
