// Enlace de invitación: /invitacion#t=<token>
// El token va en el fragmento (#), que el navegador no envía a ningún servidor ni deja en
// registros. Se guarda en este navegador hasta que la persona entre o cree su cuenta, aunque
// tenga que confirmar el correo primero.
const CLAVE = 'acevar_invitacion';

export function capturarInvitacion() {
  if (window.location.pathname.replace(/\/+$/, '') !== '/invitacion') return;
  const t = new URLSearchParams(window.location.hash.slice(1)).get('t');
  if (t && /^[0-9a-f]{64}$/.test(t)) {
    try { localStorage.setItem(CLAVE, t); } catch { /* sin almacenamiento */ }
  }
  window.history.replaceState({}, '', '/invitacion');
}

export function invitacionPendiente() {
  try { return localStorage.getItem(CLAVE) || ''; } catch { return ''; }
}

export function olvidarInvitacion() {
  try { localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ }
}

export const enlaceInvitacion = (token) => `${window.location.origin}/invitacion#t=${token}`;
