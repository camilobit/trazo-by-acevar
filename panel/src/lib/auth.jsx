import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from './supabase.js';
import { rpc } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

const CLAVE_EMPRESA = 'trazo_empresa';
const VACIO = {
  cargando: false, sesion: null, perfil: null, esSuper: false, aal: 'aal1', mfaRequerido: false,
  empresas: [], soporte: [], obrasCliente: [], error: '',
};

function leerEmpresa() { try { return localStorage.getItem(CLAVE_EMPRESA) || ''; } catch { return ''; } }

export function AuthProvider({ children }) {
  const [estado, setEstado] = useState({ ...VACIO, cargando: true });
  const [empresaId, setEmpresaIdSt] = useState(leerEmpresa);

  const cargar = useCallback(async (sesion) => {
    if (!sesion) { setEstado(VACIO); return; }
    try {
      const c = await rpc('mi_cuenta');
      setEstado({
        cargando: false, sesion, error: '',
        perfil: c?.perfil || null, esSuper: Boolean(c?.es_super), aal: c?.aal || 'aal1', mfaRequerido: Boolean(c?.mfa_requerido),
        empresas: c?.empresas || [], soporte: c?.soporte || [], obrasCliente: c?.obras_cliente || [],
      });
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

  const setEmpresaId = useCallback((id) => {
    setEmpresaIdSt(id || '');
    try { if (id) localStorage.setItem(CLAVE_EMPRESA, id); } catch { /* sin almacenamiento */ }
  }, []);

  // Empresas donde la persona trabaja (las suyas activas y las de soporte vigente).
  const contextos = [
    ...estado.empresas.filter((e) => e.estado === 'activa'),
    ...estado.soporte.filter((s) => !estado.empresas.some((e) => e.id === s.id)),
  ];
  const necesitaMFA = Boolean(estado.sesion && estado.mfaRequerido && estado.aal !== 'aal2');
  const empresa = (k) => contextos.find((e) => e.id === k) || null;

  return (
    <Ctx.Provider value={{ ...estado, necesitaMFA, contextos, empresa, empresaId, setEmpresaId, refrescar, salir }}>
      {children}
    </Ctx.Provider>
  );
}
