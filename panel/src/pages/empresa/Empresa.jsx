import { useEffect, useState } from 'react';
import { db, rpc } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { Aviso, Boton, Campo, Cargando, Insignia, useConfirmar, useDatos } from '../../components/UI.jsx';
import { MONEDAS, IDIOMAS, PAISES } from '../../lib/formato.js';

const fHora = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const ACCIONES = {
  empresa_creada: 'Empresa creada', empresa_editada: 'Datos de la empresa editados', empresa_activa: 'Empresa reactivada', empresa_suspendida: 'Empresa suspendida',
  equipo_invitado: 'Invitación al equipo', invitacion_aceptada: 'Invitación aceptada', rol_cambiado: 'Rol cambiado', miembro_quitado: 'Persona quitada del equipo',
  obra_asignada: 'Obra asignada', obra_desasignada: 'Obra desasignada', cliente_invitado: 'Cliente invitado', cliente_quitado: 'Acceso de cliente retirado',
  corte_aprobado: 'Corte aprobado', corte_reabierto: 'Corte reabierto', pago_anulado: 'Pago anulado', costo_anulado: 'Costo anulado',
  soporte_otorgado: 'Acceso de soporte otorgado', soporte_retirado: 'Acceso de soporte retirado', propietario_reinvitado: 'Nuevo enlace al propietario',
};

export default function Empresa({ e }) {
  const { refrescar } = useAuth();
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({ tipo: 'info', texto: '' });
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, dialogo] = useConfirmar();
  const soporte = useDatos(() => rpc('estado_soporte', { p_empresa: e.id }), [e.id]);
  const audit = useDatos(() => rpc('auditoria_empresa', { p_empresa: e.id, p_limite: 60 }), [e.id]);

  useEffect(() => {
    db.uno('empresas', e.id, 'nombre, moneda, idioma, prefijo, pais').then(setF).catch((er) => setMsg({ tipo: 'error', texto: er.message }));
  }, [e.id]);
  const set = (k) => (ev) => setF({ ...f, [k]: ev.target.value });

  async function guardar(ev) {
    ev.preventDefault(); setMsg({ tipo: 'info', texto: '' });
    if (f.nombre.trim().length < 2) return setMsg({ tipo: 'error', texto: 'Escribe el nombre de la empresa.' });
    if (!/^[A-Za-z]{2,5}$/.test(f.prefijo.trim())) return setMsg({ tipo: 'error', texto: 'El prefijo lleva de 2 a 5 letras, sin números ni tildes.' });
    setOcupado(true);
    try {
      await rpc('guardar_empresa', { p_empresa: e.id, p_nombre: f.nombre, p_moneda: f.moneda, p_idioma: f.idioma, p_prefijo: f.prefijo });
      await refrescar(); await audit.recargar(); setMsg({ tipo: 'info', texto: 'Guardado.' });
    } catch (er) { setMsg({ tipo: 'error', texto: er.message }); } finally { setOcupado(false); }
  }
  async function darSoporte(horas) {
    if (!(await confirmar(`¿Dar acceso de soporte a ACEVAR durante ${horas} horas? Podrá ver (sin cambiar nada) obras, clientes, pagos y costos de ${e.nombre}. Queda registrado y puedes retirarlo en cualquier momento.`, { boton: 'Dar acceso' }))) return;
    try { await rpc('dar_soporte', { p_empresa: e.id, p_horas: horas }); await soporte.recargar(); await audit.recargar(); } catch (er) { setMsg({ tipo: 'error', texto: er.message }); }
  }
  async function quitarSoporte() {
    try { await rpc('quitar_soporte', { p_empresa: e.id }); await soporte.recargar(); await audit.recargar(); } catch (er) { setMsg({ tipo: 'error', texto: er.message }); }
  }

  return (
    <div className="pag pag--angosta">
      <header className="pag__enc"><div><h1>Empresa</h1><p>Datos de {e.nombre}, acceso de soporte y registro de cambios.</p></div></header>
      <section className="tarjeta">
        <h2>Datos</h2>
        {!f ? <Cargando /> : (
          <form className="form-v" onSubmit={guardar}>
            <Campo etiqueta="Nombre"><input value={f.nombre} onChange={set('nombre')} maxLength={120} /></Campo>
            <div className="form-2">
              <Campo etiqueta="Moneda por defecto" ayuda="Para obras nuevas. Cada obra puede tener la suya.">
                <select value={f.moneda} onChange={set('moneda')}>{Object.entries(MONEDAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </Campo>
              <Campo etiqueta="Idioma por defecto para clientes">
                <select value={f.idioma} onChange={set('idioma')}>{Object.entries(IDIOMAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              </Campo>
            </div>
            <div className="form-2">
              <Campo etiqueta="Prefijo de los códigos de obra" ayuda={`Ej.: ${(f.prefijo || 'OBR').toUpperCase()}-${new Date().getFullYear()}-001`}><input value={f.prefijo} onChange={set('prefijo')} maxLength={5} /></Campo>
              <Campo etiqueta="País" ayuda="Lo define la plataforma."><input value={PAISES[f.pais] || f.pais} disabled /></Campo>
            </div>
            <Aviso tipo={msg.tipo}>{msg.texto}</Aviso>
            <div className="acciones"><Boton tipo="tinta" type="submit" cargando={ocupado}>Guardar</Boton></div>
          </form>
        )}
      </section>
      <section className="tarjeta">
        <div className="tarjeta__enc">
          <h2>Acceso de soporte</h2>
          {soporte.datos ? <Insignia tono="alerta">Activo hasta {fHora.format(new Date(soporte.datos))}</Insignia> : <Insignia>Cerrado</Insignia>}
        </div>
        <p className="nota">El equipo de ACEVAR no ve los datos de tu empresa. Si necesitas ayuda, puedes abrirle acceso de solo lectura por unas horas.</p>
        <div className="acciones">
          {soporte.datos ? <Boton tipo="peligro" onClick={quitarSoporte}>Retirar acceso ahora</Boton> : <>
            <Boton onClick={() => darSoporte(4)}>Abrir 4 horas</Boton>
            <Boton onClick={() => darSoporte(24)}>Abrir 24 horas</Boton>
          </>}
        </div>
      </section>
      <section className="tarjeta">
        <h2>Registro de cambios</h2>
        {audit.cargando ? <Cargando /> : audit.error ? <Aviso tipo="error">{audit.error}</Aviso> : !audit.datos.length ? <p className="nota">Sin registros.</p> : (
          <ul className="auditoria">
            {audit.datos.map((a, i) => (
              <li key={i}>
                <time>{fHora.format(new Date(a.creado))}</time>
                <b>{ACCIONES[a.accion] || a.accion}</b>
                <span className="sub">{[a.actor, a.detalle?.email, a.detalle?.rol, a.detalle?.motivo].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {dialogo}
    </div>
  );
}
