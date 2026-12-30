import { useMemo, useState } from 'react';
import { db, rpc } from '../../lib/api.js';
import { Link } from '../../lib/router.jsx';
import { Aviso, Boton, Campo, Cargando, Insignia, Modal, Vacio, useConfirmar, useDatos } from '../../components/UI.jsx';
import EnlaceInvitacion from '../../components/EnlaceInvitacion.jsx';
import { ESTADOS } from '../../lib/formato.js';
import Icon from '../../components/Icon.jsx';

const VACIO = { nombre: '', email: '', telefono: '', documento: '', ciudad: '', notas: '' };

export default function Clientes({ e }) {
  const edita = ['propietario', 'administrador', 'director'].includes(e.rol);
  const borra = ['propietario', 'administrador'].includes(e.rol);
  const { cargando, datos, error: errCarga, recargar } = useDatos(() => rpc('clientes_empresa', { p_empresa: e.id }), [e.id]);
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null);
  const [enlace, setEnlace] = useState(null);
  const [error, setError] = useState('');
  const [confirmar, dialogo] = useConfirmar();

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (datos || []).filter((c) => !t || [c.nombre, c.email, c.telefono, c.documento].some((v) => String(v || '').toLowerCase().includes(t)));
  }, [datos, q]);

  async function darAcceso(c, o) {
    setError('');
    try { setEnlace({ inv: await rpc('invitar_cliente', { p_proyecto: o.id, p_email: c.email }), para: `seguir el avance de "${o.nombre}"` }); await recargar(); }
    catch (er) { setError(er.message); }
  }
  async function borrar(c) {
    if (!(await confirmar(`¿Borrar a ${c.nombre} de tu lista de clientes? Sus obras se conservan, sin cliente asignado. Si tiene acceso a alguna obra, lo mantiene hasta que se lo quites.`, { boton: 'Borrar', peligro: true }))) return;
    try { await db.borrar('clientes', c.id); await recargar(); } catch (er) { setError(er.message); }
  }

  return (
    <div className="pag">
      <header className="pag__enc">
        <div><h1>Clientes</h1><p>Las personas para quienes construye {e.nombre}, con sus obras y su acceso a la plataforma.</p></div>
        {edita && <Boton tipo="flexo" icono="mas" onClick={() => setForm({ ...VACIO })}>Nuevo cliente</Boton>}
      </header>
      <Aviso tipo="error" onCerrar={() => setError('')}>{error || errCarga}</Aviso>
      {cargando ? <Cargando /> : !datos?.length ? (
        <Vacio icono="persona" titulo="Aún no tienes clientes" accion={edita && <Boton tipo="tinta" icono="mas" onClick={() => setForm({ ...VACIO })}>Nuevo cliente</Boton>}>
          También puedes crearlos al registrar una obra nueva.
        </Vacio>
      ) : (
        <>
          <div className="buscar"><Icon name="lupa" size={16} /><input type="search" placeholder="Buscar por nombre, correo, celular o documento" value={q} onChange={(ev) => setQ(ev.target.value)} aria-label="Buscar clientes" /></div>
          <ul className="clientes">
            {lista.map((c) => (
              <li key={c.id} className="tarjeta cliente">
                <div className="cliente__enc">
                  <div>
                    <h2>{c.nombre}</h2>
                    <p className="sub">{[c.email, c.telefono, c.documento && `Doc. ${c.documento}`, c.ciudad].filter(Boolean).join(' · ') || 'Sin datos de contacto'}</p>
                  </div>
                  <div className="acciones">
                    <Insignia tono={c.con_cuenta ? 'ok' : 'neutro'}>{c.con_cuenta ? 'Tiene cuenta' : 'Sin cuenta'}</Insignia>
                    {edita && <button type="button" className="icono-b" aria-label={`Editar ${c.nombre}`} onClick={() => setForm({ ...VACIO, ...Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v ?? ''])) })}><Icon name="editar" size={16} /></button>}
                    {borra && <button type="button" className="icono-b" aria-label={`Borrar ${c.nombre}`} onClick={() => borrar(c)}><Icon name="borrar" size={16} /></button>}
                  </div>
                </div>
                {c.notas && <p className="cliente__notas">{c.notas}</p>}
                {!c.obras.length ? <p className="nota">Sin obras asignadas.</p> : (
                  <ul className="cliente__obras">
                    {c.obras.map((o) => (
                      <li key={o.id}>
                        <Link to={`/obra/${o.id}`} className="obra-n">{o.nombre}</Link>
                        <span className="sub">{o.codigo}, {ESTADOS[o.estado]}</span>
                        {o.acceso ? <Insignia tono="ok">Ve su obra</Insignia>
                          : edita && c.email ? <Boton className="b--p" icono="enlace" onClick={() => darAcceso(c, o)}>Dar acceso</Boton>
                          : <span className="sub">{c.email ? 'Sin acceso' : 'Agrega su correo para darle acceso'}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <ClienteForm form={form} setForm={setForm} empresaId={e.id} onListo={recargar} />
      <Modal titulo="Enlace de acceso" abierto={Boolean(enlace)} onCerrar={() => setEnlace(null)} ancho={560}>
        {enlace && <EnlaceInvitacion inv={enlace.inv} para={enlace.para} onCerrar={() => setEnlace(null)} />}
      </Modal>
      {dialogo}
    </div>
  );
}

function ClienteForm({ form, setForm, empresaId, onListo }) {
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!form) return null;
  const set = (k) => (ev) => setForm({ ...form, [k]: ev.target.value });
  const cerrar = () => { setForm(null); setError(''); };

  async function guardar() {
    setError('');
    if (form.nombre.trim().length < 2) return setError('Escribe el nombre del cliente.');
    const email = form.email.trim().toLowerCase();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setError('Revisa el correo.');
    const fila = {
      nombre: form.nombre.trim(), email: email || null, telefono: form.telefono.trim() || null, documento: form.documento.trim() || null,
      ciudad: form.ciudad.trim() || null, notas: form.notas.trim() || null,
    };
    setOcupado(true);
    try {
      if (form.id) await db.actualizar('clientes', form.id, fila);
      else await db.insertar('clientes', { ...fila, empresa_id: empresaId }, 'id');
      await onListo(); cerrar();
    } catch (er) { setError(/duplicate|ya existe/i.test(er.message) ? 'Ya tienes un cliente con ese correo.' : er.message); } finally { setOcupado(false); }
  }

  return (
    <Modal titulo={form.id ? 'Editar cliente' : 'Nuevo cliente'} abierto onCerrar={cerrar}
      pie={<><Boton onClick={cerrar}>Cancelar</Boton><Boton tipo="tinta" onClick={guardar} cargando={ocupado}>Guardar</Boton></>}>
      <div className="form-g">
        <Campo etiqueta="Nombre" ancho="full"><input value={form.nombre} onChange={set('nombre')} maxLength={160} /></Campo>
        <Campo etiqueta="Correo" ayuda="Con este correo crea su cuenta para ver su obra."><input type="email" value={form.email} onChange={set('email')} maxLength={160} /></Campo>
        <Campo etiqueta="Celular"><input value={form.telefono} onChange={set('telefono')} maxLength={30} inputMode="tel" /></Campo>
        <Campo etiqueta="Documento (opcional)"><input value={form.documento} onChange={set('documento')} maxLength={30} /></Campo>
        <Campo etiqueta="Ciudad (opcional)"><input value={form.ciudad} onChange={set('ciudad')} maxLength={60} /></Campo>
        <Campo etiqueta="Notas internas (opcional)" ancho="full" ayuda="El cliente no las ve."><textarea rows={3} value={form.notas} onChange={set('notas')} maxLength={2000} /></Campo>
      </div>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
