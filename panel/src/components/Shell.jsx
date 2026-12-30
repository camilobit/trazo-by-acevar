import { useState } from 'react';
import { Link, navegar } from '../lib/router.jsx';
import { useAuth } from '../lib/auth.jsx';
import { MARCA, URL_SITIO } from '../lib/config.js';
import { ROLES } from '../lib/formato.js';
import Icon from './Icon.jsx';

export function Sello({ tam = 34 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 64 64" aria-hidden="true" style={{ flex: 'none' }}>
      <rect width="64" height="64" rx="8" fill="#0F172A" />
      <path d="M19 44 30.2 14h3.6L45 44h-6.4l-2.4-6.8H27.8L25.4 44H19Zm10.6-12h4.8L32 24.6 29.6 32Z" fill="#fff" />
      <rect y="50" width="64" height="14" fill="#F2B705" />
      <path d="M8 50v6M16 50v4M24 50v6M32 50v4M40 50v6M48 50v4M56 50v6" stroke="#0F172A" strokeWidth="1.5" />
    </svg>
  );
}

// Menú de lo que cada rol puede abrir dentro de una empresa.
export function menuEmpresa(e) {
  if (!e) return [];
  const r = e.rol;
  const base = `/e/${e.id}`;
  return [
    { to: base, t: 'Obras', icono: 'tablero', exacto: true },
    ['propietario', 'administrador', 'director', 'contabilidad', 'soporte'].includes(r) && { to: `${base}/clientes`, t: 'Clientes', icono: 'persona' },
    ['propietario', 'administrador'].includes(r) && { to: `${base}/equipo`, t: 'Equipo', icono: 'equipo' },
    e.es_sitio && ['propietario', 'administrador'].includes(r) && { to: `${base}/solicitudes`, t: 'Solicitudes', icono: 'bandeja' },
    r === 'propietario' && { to: `${base}/empresa`, t: 'Empresa', icono: 'edificio' },
  ].filter(Boolean);
}

export default function Shell({ ruta, empresaActual, children }) {
  const { perfil, sesion, salir, esSuper, aal, obrasCliente, contextos } = useAuth();
  const [abierto, setAbierto] = useState(false);
  const e = empresaActual;
  const items = [
    ...menuEmpresa(e),
    obrasCliente.length > 0 && { to: '/obras', t: obrasCliente.length === 1 ? 'Mi obra' : 'Mis obras', icono: 'obra' },
    esSuper && aal === 'aal2' && { to: '/plataforma', t: 'Plataforma', icono: 'escudo' },
    { to: '/cuenta', t: 'Mi cuenta', icono: 'llave' },
  ].filter(Boolean);
  const activo = (it) => (it.exacto ? ruta === it.to || (ruta.startsWith('/obra/') && it.to.startsWith('/e/')) : ruta === it.to || ruta.startsWith(`${it.to}/`));

  return (
    <div className="app">
      <header className="barra-sup">
        <Link to="/" className="marca-p"><Sello tam={30} /><b>{MARCA}</b></Link>
        <button type="button" className="icono-b" onClick={() => setAbierto((v) => !v)} aria-label="Menú" aria-expanded={abierto}><Icon name={abierto ? 'cerrar' : 'menu'} size={22} /></button>
      </header>
      <aside className={`lat ${abierto ? 'lat--abierto' : ''}`}>
        <Link to="/" className="marca-p lat__marca"><Sello /><span><b>{MARCA}</b><small>by ACEVAR</small></span></Link>
        {e && (
          <div className="lat__emp">
            {contextos.length > 1 ? (
              <label>
                <span className="sr">Empresa</span>
                <select value={e.id} onChange={(ev) => { setAbierto(false); navegar(`/e/${ev.target.value}`); }}>
                  {contextos.map((c) => <option key={c.id} value={c.id}>{c.nombre}{c.rol === 'soporte' ? ' (soporte)' : ''}</option>)}
                </select>
              </label>
            ) : <b>{e.nombre}</b>}
            <small>{ROLES[e.rol] || e.rol}{e.rol === 'soporte' ? ', solo lectura' : ''}</small>
          </div>
        )}
        <nav aria-label="Panel">
          {items.map((it) => (
            <Link key={it.to} to={it.to} onClick={() => setAbierto(false)} className={`lat__i ${activo(it) ? 'on' : ''}`}><Icon name={it.icono} />{it.t}</Link>
          ))}
        </nav>
        <div className="lat__pie">
          {URL_SITIO && <a className="lat__i" href={URL_SITIO} target="_blank" rel="noopener noreferrer"><Icon name="mundo" />Ver sitio web</a>}
          <div className="lat__user">
            <span className="lat__av"><Icon name="persona" size={16} /></span>
            <span><b>{perfil?.nombre || 'Mi cuenta'}</b><small>{sesion?.user?.email}</small></span>
          </div>
          <button type="button" className="lat__i" onClick={salir}><Icon name="salir" />Cerrar sesión</button>
        </div>
      </aside>
      <main className="cont-p" id="contenido">{children}</main>
    </div>
  );
}
