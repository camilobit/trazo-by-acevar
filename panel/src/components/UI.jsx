import { useEffect, useRef, useState, useCallback } from 'react';
import Icon from './Icon.jsx';
import { pct as fPct } from '../lib/formato.js';

export function Boton({ tipo = 'linea', icono, children, cargando, className = '', ...resto }) {
  return (
    <button type="button" className={`b b--${tipo} ${className}`} disabled={cargando || resto.disabled} {...resto}>
      {icono && <Icon name={icono} size={17} />}
      {children && <span>{cargando ? 'Procesando…' : children}</span>}
    </button>
  );
}

export function Campo({ etiqueta, ayuda, error, children, ancho, className = '' }) {
  return (
    <label className={`campo ${ancho ? `campo--${ancho}` : ''} ${className}`}>
      <span className="campo__e">{etiqueta}</span>
      {children}
      {ayuda && !error && <small className="campo__a">{ayuda}</small>}
      {error && <small className="campo__err">{error}</small>}
    </label>
  );
}

export function Interruptor({ checked, onChange, children, ayuda }) {
  return (
    <label className="interruptor">
      <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} />
      <span className="interruptor__p" aria-hidden="true" />
      <span><b>{children}</b>{ayuda && <small>{ayuda}</small>}</span>
    </label>
  );
}

export function Modal({ titulo, abierto, onCerrar, children, pie, ancho = 560 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return;
    const anterior = document.activeElement;
    const f = (e) => { if (e.key === 'Escape') onCerrar(); };
    document.addEventListener('keydown', f);
    document.body.style.overflow = 'hidden';
    setTimeout(() => ref.current?.querySelector('input, select, textarea, button')?.focus(), 30);
    return () => { document.removeEventListener('keydown', f); document.body.style.overflow = ''; anterior?.focus?.(); };
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="modal__caja" role="dialog" aria-modal="true" aria-label={titulo} ref={ref} style={{ maxWidth: ancho }}>
        <header className="modal__enc">
          <h2>{titulo}</h2>
          <button type="button" className="icono-b" onClick={onCerrar} aria-label="Cerrar"><Icon name="cerrar" /></button>
        </header>
        <div className="modal__cuerpo">{children}</div>
        {pie && <footer className="modal__pie">{pie}</footer>}
      </div>
    </div>
  );
}

// Confirmación con promesa: const ok = await confirmar('¿Borrar?')
export function useConfirmar() {
  const [st, setSt] = useState(null);
  const confirmar = useCallback((mensaje, { boton = 'Confirmar', peligro = false } = {}) =>
    new Promise((resolver) => setSt({ mensaje, boton, peligro, resolver })), []);
  const cerrar = (v) => { st?.resolver(v); setSt(null); };
  const dialogo = (
    <Modal titulo="Confirmar" abierto={Boolean(st)} onCerrar={() => cerrar(false)} ancho={440}
      pie={<><Boton onClick={() => cerrar(false)}>Cancelar</Boton><Boton tipo={st?.peligro ? 'peligro' : 'tinta'} onClick={() => cerrar(true)}>{st?.boton}</Boton></>}>
      <p>{st?.mensaje}</p>
    </Modal>
  );
  return [confirmar, dialogo];
}

export function Aviso({ tipo = 'info', children, onCerrar }) {
  if (!children) return null;
  return (
    <div className={`aviso aviso--${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>
      <Icon name={tipo === 'error' ? 'alerta' : 'check'} size={18} />
      <div>{children}</div>
      {onCerrar && <button type="button" className="icono-b" onClick={onCerrar} aria-label="Cerrar aviso"><Icon name="cerrar" size={16} /></button>}
    </div>
  );
}

export function Cargando({ texto = 'Cargando…' }) {
  return <div className="cargando" role="status"><span className="cargando__r" aria-hidden="true" />{texto}</div>;
}

export function Vacio({ icono = 'obra', titulo, children, accion }) {
  return (
    <div className="vacio">
      <Icon name={icono} size={30} />
      <h3>{titulo}</h3>
      {children && <p>{children}</p>}
      {accion}
    </div>
  );
}

export function Insignia({ tono = 'neutro', children }) {
  return <span className={`ins ins--${tono}`}>{children}</span>;
}

// Barra de avance con marca opcional del tiempo transcurrido.
export function Barra({ valor = 0, marca, etiqueta, grande }) {
  const v = Math.max(0, Math.min(100, Number(valor) || 0));
  const exc = Number(valor) > 100;
  return (
    <div className={`barra ${grande ? 'barra--g' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Number(valor) || 0)} aria-label={etiqueta || 'Avance'}>
      <span className={`barra__v ${exc ? 'barra__v--exc' : ''}`} style={{ width: `${v}%` }} />
      {marca !== null && marca !== undefined && (
        <span className="barra__m" style={{ left: `${Math.max(0, Math.min(100, marca))}%` }} title={`Tiempo transcurrido: ${fPct(marca)}`} />
      )}
    </div>
  );
}

export function Dato({ etiqueta, valor, sub, tono }) {
  return (
    <div className={`dato ${tono ? `dato--${tono}` : ''}`}>
      <span className="dato__e">{etiqueta}</span>
      <b className="dato__v">{valor}</b>
      {sub && <span className="dato__s">{sub}</span>}
    </div>
  );
}

// Hook para cargar datos con estado de carga y error.
export function useDatos(cargar, deps = []) {
  const [st, setSt] = useState({ cargando: true, datos: null, error: '' });
  const recargar = useCallback(async () => {
    try {
      const datos = await cargar();
      setSt({ cargando: false, datos, error: '' });
    } catch (e) {
      setSt((s) => ({ ...s, cargando: false, error: e.message }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { recargar(); }, [recargar]);
  return { ...st, recargar };
}
