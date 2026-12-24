import { useAuth } from './lib/auth.jsx';
import { useRuta, coincidir, Redirigir } from './lib/router.jsx';
import { CONFIGURADO } from './lib/config.js';
import { Cargando, Aviso, Boton } from './components/UI.jsx';
import Shell from './components/Shell.jsx';
import Entrar from './pages/Entrar.jsx';
import Restablecer from './pages/Restablecer.jsx';
import MisObras from './pages/MisObras.jsx';
import Tablero from './pages/admin/Tablero.jsx';
import Solicitudes from './pages/admin/Solicitudes.jsx';
import Ajustes from './pages/admin/Ajustes.jsx';
import Obra from './pages/obra/Obra.jsx';
import Acta from './pages/obra/Acta.jsx';
import AceptarInvitacion from './pages/AceptarInvitacion.jsx';
import { invitacionPendiente } from './lib/invitacion.js';

export default function App() {
  const ruta = useRuta();
  const { cargando, sesion, esAdmin, obras, error, salir } = useAuth();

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
  if (invitacionPendiente()) return <AceptarInvitacion />;
  if (error) {
    return (
      <main className="centro"><div className="caja-c">
        <h1>No pudimos cargar tu cuenta</h1>
        <Aviso tipo="error">{error}</Aviso>
        <Boton onClick={salir}>Cerrar sesión</Boton>
      </div></main>
    );
  }

  let m;
  if ((m = coincidir('/obra/:id/corte/:corte', ruta))) return <Acta id={m.id} corteId={m.corte} />;

  let pagina;
  if (ruta === '/') {
    pagina = <Redirigir a={esAdmin ? '/admin' : obras.length === 1 ? `/obra/${obras[0].id}` : '/obras'} />;
  } else if (ruta.startsWith('/admin')) {
    if (!esAdmin) pagina = <Redirigir a="/" />;
    else if (ruta === '/admin') pagina = <Tablero />;
    else if (ruta === '/admin/solicitudes') pagina = <Solicitudes />;
    else if (ruta === '/admin/ajustes') pagina = <Ajustes />;
    else pagina = <Redirigir a="/admin" />;
  } else if (ruta === '/obras') {
    pagina = esAdmin ? <Redirigir a="/admin" /> : <MisObras />;
  } else if ((m = coincidir('/obra/:id/:tab?', ruta))) {
    pagina = <Obra key={m.id} id={m.id} tab={m.tab} />;
  } else {
    pagina = <Redirigir a="/" />;
  }
  return <Shell ruta={ruta}>{pagina}</Shell>;
}
