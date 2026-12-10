import { useEffect, useState } from 'react';

// Router mínimo con History API (mismo patrón que el panel de ACEVAR GROUP),
// con soporte de parámetros: coincidir('/obra/:id/:tab?', ruta).

export function navegar(a, reemplazar = false) {
  if (reemplazar) window.history.replaceState({}, '', a); else window.history.pushState({}, '', a);
  window.dispatchEvent(new Event('navegar'));
  window.scrollTo(0, 0);
}

export function useRuta() {
  const [p, setP] = useState(window.location.pathname);
  useEffect(() => {
    const f = () => setP(window.location.pathname);
    window.addEventListener('popstate', f);
    window.addEventListener('navegar', f);
    return () => { window.removeEventListener('popstate', f); window.removeEventListener('navegar', f); };
  }, []);
  return p.replace(/\/+$/, '') || '/';
}

export function coincidir(patron, ruta) {
  const a = patron.split('/').filter(Boolean);
  const b = ruta.split('/').filter(Boolean);
  const params = {};
  for (let i = 0; i < a.length; i++) {
    const seg = a[i];
    const opcional = seg.endsWith('?');
    const nombre = seg.replace(/^:/, '').replace(/\?$/, '');
    if (seg.startsWith(':')) {
      if (b[i] === undefined) { if (opcional) continue; return null; }
      params[nombre] = decodeURIComponent(b[i]);
    } else if (seg !== b[i]) return null;
  }
  if (b.length > a.length) return null;
  return params;
}

export function Link({ to, children, onClick, ...resto }) {
  const externo = /^(https?:|mailto:|tel:)/.test(to);
  return (
    <a href={to} {...resto}
      onClick={(e) => {
        onClick?.(e);
        if (externo || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button || resto.target) return;
        e.preventDefault();
        navegar(to);
      }}>
      {children}
    </a>
  );
}

export function Redirigir({ a }) {
  useEffect(() => { navegar(a, true); }, [a]);
  return null;
}
