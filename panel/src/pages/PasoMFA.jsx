import { useAuth } from '../lib/auth.jsx';
import { PedirCodigo } from '../components/DosPasos.jsx';
import { Sello } from '../components/Shell.jsx';
import { MARCA } from '../lib/config.js';

// Puerta de entrada para propietarios, administradores, contabilidad y superadmin:
// sin el segundo factor, la base no les muestra ningún dato.
export default function PasoMFA() {
  const { refrescar, salir, sesion } = useAuth();
  return (
    <main className="centro">
      <div className="caja-c caja-c--mfa">
        <div className="marca-c"><Sello tam={40} /><b>{MARCA}</b></div>
        <h1>Confirma que eres tú</h1>
        <p className="nota">Tu rol maneja dinero y datos de clientes, así que pedimos un código de tu celular cada vez que entras.</p>
        <PedirCodigo onListo={refrescar} />
        <p className="nota">Entraste como {sesion?.user?.email}. <button type="button" className="enlace-b" onClick={salir}>Salir</button></p>
      </div>
    </main>
  );
}
