import { useEffect, useState } from 'react';
import { rpc } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { navegar } from '../lib/router.jsx';
import { invitacionPendiente, olvidarInvitacion } from '../lib/invitacion.js';
import { Aviso, Boton, Cargando } from '../components/UI.jsx';

// Una sola llamada aunque React monte el componente dos veces (modo estricto).
let intento = null;

export default function AceptarInvitacion() {
  const { refrescar, salir, sesion } = useAuth();
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    intento = intento || rpc('aceptar_invitacion', { p_token: invitacionPendiente() });
    intento.then(async (r) => {
      olvidarInvitacion(); intento = null;
      await refrescar();
      navegar(r.proyecto_id ? `/obra/${r.proyecto_id}` : `/e/${r.empresa_id}`, true);
    }).catch((e) => { intento = null; if (vivo) setError(e.message); });
    return () => { vivo = false; };
  }, [refrescar]);

  const descartar = () => { olvidarInvitacion(); navegar('/', true); window.location.reload(); };
  return (
    <main className="centro"><div className="caja-c">
      <h1>Invitación</h1>
      {!error ? <Cargando texto="Activando tu acceso…" /> : (
        <>
          <Aviso tipo="error">{error}</Aviso>
          <p className="nota">Entraste como {sesion?.user?.email}.</p>
          <div className="fila-b">
            <Boton onClick={async () => { await salir(); }}>Entrar con otra cuenta</Boton>
            <Boton tipo="tinta" onClick={descartar}>Ir a mi panel</Boton>
          </div>
        </>
      )}
    </div></main>
  );
}
