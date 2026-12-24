import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { Campo, Aviso, Boton } from '../components/UI.jsx';
import { Sello } from '../components/Shell.jsx';
import { MARCA } from '../lib/config.js';

const traducir = (m = '') => {
  if (/invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/already registered|already been registered/i.test(m)) return 'Ese correo ya tiene una cuenta. Ingresa con tu contraseña.';
  if (/password/i.test(m) && /6|least|short/i.test(m)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/email not confirmed/i.test(m)) return 'Confirma tu correo desde el mensaje que te enviamos y vuelve a intentarlo.';
  if (/rate limit|too many/i.test(m)) return 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
  if (/Failed to fetch/i.test(m)) return 'No hay conexión con el servidor. Revisa tu internet.';
  return m || 'No se pudo completar la acción.';
};

export default function Entrar({ invitado = false }) {
  const [modo, setModo] = useState(invitado ? 'registro' : 'entrar'); // entrar | registro | olvido
  const [f, setF] = useState({ nombre: '', email: '', clave: '' });
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function enviar(e) {
    e.preventDefault();
    setError(''); setAviso(''); setOcupado(true);
    const email = f.email.trim().toLowerCase();
    try {
      if (modo === 'entrar') {
        const { error: er } = await supabase.auth.signInWithPassword({ email, password: f.clave });
        if (er) throw er;
      } else if (modo === 'registro') {
        if (f.nombre.trim().length < 2) throw new Error('Escribe tu nombre.');
        if (f.clave.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');
        const { data, error: er } = await supabase.auth.signUp({
          email, password: f.clave,
          options: { data: { nombre: f.nombre.trim() }, emailRedirectTo: window.location.origin },
        });
        if (er) throw er;
        if (!data.session) {
          setAviso('Te enviamos un correo para confirmar tu cuenta. Ábrelo y luego ingresa aquí.');
          setModo('entrar');
        }
      } else {
        const { error: er } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/restablecer` });
        if (er) throw er;
        setAviso('Si el correo tiene una cuenta, te llegará un enlace para crear una contraseña nueva.');
        setModo('entrar');
      }
    } catch (err) { setError(traducir(err.message)); } finally { setOcupado(false); }
  }

  const titulos = { entrar: 'Ingresa a tu panel', registro: 'Crea tu cuenta', olvido: 'Recupera tu contraseña' };
  return (
    <main className="acceso-p">
      <div className="acceso-p__lado" aria-hidden="true">
        <div>
          <Sello tam={48} />
          <p className="acceso-p__lema">Cada metro medido.<br />Cada peso a la vista.</p>
          <p className="acceso-p__sub">Avance, presupuesto, cortes y bitácora de tu obra en un solo lugar.</p>
        </div>
      </div>
      <div className="acceso-p__form">
        <form onSubmit={enviar} className="caja-c" noValidate>
          <p className="acceso-p__marca">{MARCA}</p>
          <h1>{titulos[modo]}</h1>
          {invitado && modo !== 'registro' && <p className="nota">Te invitaron a seguir una obra. Entra o crea tu cuenta <b>con el mismo correo al que te llegó la invitación</b>.</p>}
          {modo === 'registro' && (
            <p className="nota">Usa el mismo correo al que te llegó la invitación. Si te pedimos confirmar el correo, hazlo y vuelve a abrir el enlace de la invitación.</p>
          )}
          {modo === 'registro' && (
            <Campo etiqueta="Nombre"><input value={f.nombre} onChange={set('nombre')} autoComplete="name" required maxLength={120} /></Campo>
          )}
          <Campo etiqueta="Correo"><input type="email" value={f.email} onChange={set('email')} autoComplete="email" required inputMode="email" /></Campo>
          {modo !== 'olvido' && (
            <Campo etiqueta="Contraseña" ayuda={modo === 'registro' ? 'Mínimo 8 caracteres.' : undefined}>
              <input type="password" value={f.clave} onChange={set('clave')} autoComplete={modo === 'registro' ? 'new-password' : 'current-password'} required minLength={modo === 'registro' ? 8 : undefined} />
            </Campo>
          )}
          <Aviso tipo="error">{error}</Aviso>
          <Aviso>{aviso}</Aviso>
          <Boton tipo="flexo" type="submit" cargando={ocupado} className="b--ancho">
            {modo === 'entrar' ? 'Ingresar' : modo === 'registro' ? 'Crear cuenta' : 'Enviar enlace'}
          </Boton>
          <div className="acceso-p__alt">
            {modo === 'entrar' && <>
              <button type="button" className="enlace-b" onClick={() => { setModo('olvido'); setError(''); }}>Olvidé mi contraseña</button>
              <button type="button" className="enlace-b" onClick={() => { setModo('registro'); setError(''); }}>Me invitaron a una obra: crear cuenta</button>
            </>}
            {modo !== 'entrar' && <button type="button" className="enlace-b" onClick={() => { setModo('entrar'); setError(''); }}>Volver a ingresar</button>}
          </div>
        </form>
      </div>
    </main>
  );
}
