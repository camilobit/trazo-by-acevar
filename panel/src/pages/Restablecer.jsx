import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { navegar } from '../lib/router.jsx';
import { Campo, Aviso, Boton } from '../components/UI.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function Restablecer() {
  const { sesion, refrescar } = useAuth();
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function guardar(e) {
    e.preventDefault();
    setError('');
    if (clave.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setOcupado(true);
    const { error: er } = await supabase.auth.updateUser({ password: clave });
    setOcupado(false);
    if (er) { setError(er.message); return; }
    await refrescar();
    navegar('/', true);
  }

  return (
    <main className="centro">
      <form className="caja-c" onSubmit={guardar}>
        <h1>Crea una contraseña nueva</h1>
        {!sesion ? (
          <Aviso tipo="error">El enlace venció o ya se usó. Pide uno nuevo desde "Olvidé mi contraseña".</Aviso>
        ) : (
          <>
            <Campo etiqueta="Contraseña nueva" ayuda="Mínimo 8 caracteres.">
              <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="new-password" />
            </Campo>
            <Aviso tipo="error">{error}</Aviso>
            <Boton tipo="flexo" type="submit" cargando={ocupado} className="b--ancho">Guardar contraseña</Boton>
          </>
        )}
        <button type="button" className="enlace-b" onClick={() => navegar('/', true)}>Ir al inicio</button>
      </form>
    </main>
  );
}
