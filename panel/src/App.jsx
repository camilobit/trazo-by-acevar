import { useEffect } from 'react';
import { useAuth } from './lib/auth.jsx';
import { useRuta, coincidir, Redirigir } from './lib/router.jsx';
import { CONFIGURADO } from './lib/config.js';
import { Cargando, Aviso, Boton } from './components/UI.jsx';
import Shell, { menuEmpresa } from './components/Shell.jsx';
import Entrar from './pages/Entrar.jsx';
import Restablecer from './pages/Restablecer.jsx';
import PasoMFA from './pages/PasoMFA.jsx';
import MisObras from './pages/MisObras.jsx';
import Cuenta from './pages/Cuenta.jsx';
import Plataforma from './pages/Plataforma.jsx';
import Tablero from './pages/empresa/Tablero.jsx';
import Clientes from './pages/empresa/Clientes.jsx';
import Equipo from './pages/empresa/Equipo.jsx';
import Solicitudes from './pages/empresa/Solicitudes.jsx';
import Empresa from './pages/empresa/Empresa.jsx';
import Obra from './pages/obra/Obra.jsx';
import Acta from './pages/obra/Acta.jsx';
import AceptarInvitacion from './pages/AceptarInvitacion.jsx';
import { invitacionPendiente } from './lib/invitacion.js';

const SECCIONES = { clientes: Clientes, equipo: Equipo, solicitudes: Solicitudes, empresa: Empresa };

export default function App() {
  const ruta = useRuta();
  const { cargando, sesion, error, salir, necesitaMFA, contextos, empresa, empresaId, setEmpresaId, obrasCliente, esSuper } = useAuth();
  const me = coincidir('/e/:empresa/:seccion?', ruta);
  const enRuta = me && empresa(me.empresa);
  useEffect(() => { if (enRuta) setEmpresaId(enRuta.id); }, [enRuta, setEmpresaId]);

  if (!CONFIGURADO) {
    return (
      <main className="centro"><div className="caja-c">
        <h1>Falta configurar el panel</h1>
        <p>Crea el archivo <code>.env</code> con <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> (ver <code>.env.example</code>).</p>
      </div></main>
    );
  }
  if (cargando) return <main className="centro"><Cargando /></main>;
  if (ruta === '/restablecer') return <Restablecer />;
  if (!sesion) return <Entrar invitado={Boolean(invitacionPendiente())} />;
  if (error) {
    return (
      <main className="centro"><div className="caja-c">
        <h1>No pudimos cargar tu cuenta</h1>
        <Aviso tipo="error">{error}</Aviso>
        <Boton onClick={salir}>Cerrar sesión</Boton>
      </div></main>
    );
  }
  if (necesitaMFA) return <PasoMFA />;
  if (invitacionPendiente()) return <AceptarInvitacion />;

  let m;
  if ((m = coincidir('/obra/:id/corte/:corte', ruta))) return <Acta id={m.id} corteId={m.corte} />;

  const actual = enRuta || empresa(empresaId) || contextos[0] || null;
  let pagina;
  if (ruta === '/') {
    const destino = contextos.length ? `/e/${(empresa(empresaId) || contextos[0]).id}`
      : obrasCliente.length === 1 ? `/obra/${obrasCliente[0].id}`
      : esSuper ? '/plataforma' : '/obras';
    pagina = <Redirigir a={destino} />;
  } else if (me) {
    const e = enRuta;
    const Comp = me.seccion ? SECCIONES[me.seccion] : Tablero;
    const permitido = e && (!me.seccion || menuEmpresa(e).some((it) => it.to.endsWith(`/${me.seccion}`)));
    pagina = permitido && Comp ? <Comp key={`${e.id}-${me.seccion || ''}`} e={e} /> : <Redirigir a="/" />;
  } else if (ruta === '/obras') {
    // "Mis obras" es la vista del cliente; quien no es cliente de ninguna obra va a su empresa.
    pagina = obrasCliente.length || !contextos.length ? <MisObras /> : <Redirigir a="/" />;
  } else if (ruta === '/cuenta') {
    pagina = <Cuenta />;
  } else if (ruta === '/plataforma') {
    pagina = esSuper ? <Plataforma /> : <Redirigir a="/" />;
  } else if ((m = coincidir('/obra/:id/:tab?', ruta))) {
    pagina = <Obra key={m.id} id={m.id} tab={m.tab} />;
  } else {
    pagina = <Redirigir a="/" />;
  }
  return <Shell ruta={ruta} empresaActual={actual}>{pagina}</Shell>;
}
