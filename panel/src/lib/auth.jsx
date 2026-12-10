import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { rpc } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

const VACIO = { cargando: false, sesion: null, esAdmin: false, perfil: null, obras: [], error: '' };

export function AuthProvider({ children }) {
  const [estado, setEstado] = useState({ ...VACIO, cargando: true });

  const cargar = useCallback(async (sesion) => {
    if (!sesion) { setEstado(VACIO); return; }
    try {
      const c = await rpc('mi_cuenta');
      setEstado({ cargando: false, sesion, esAdmin: Boolean(c?.es_admin), perfil: c?.perfil || null, obras: c?.obras || [], error: '' });
    } catch (e) {
      setEstado({ ...VACIO, sesion, error: e.message });
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => cargar(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (evento === 'PASSWORD_RECOVERY') { window.history.replaceState({}, '', '/restablecer'); window.dispatchEvent(new Event('navegar')); }
      if (evento === 'TOKEN_REFRESHED') return;
      setTimeout(() => cargar(sesion), 0);
    });
    return () => sub?.subscription?.unsubscribe();
  }, [cargar]);

  const refrescar = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    await cargar(data.session);
  }, [cargar]);

  const salir = useCallback(async () => { await supabase.auth.signOut(); }, []);

  return <Ctx.Provider value={{ ...estado, refrescar, salir }}>{children}</Ctx.Provider>;
}
