import { useEffect, useState } from 'react';
import { factoresVerificados, inscribir, verificarCodigo } from '../lib/mfa.js';
import { Aviso, Boton, Campo, Cargando } from './UI.jsx';

// Campo de 6 dígitos, listo para pegar o autocompletar desde la app.
export function CodigoInput({ valor, onCambio, autoFocus = true }) {
  return (
    <input className="codigo-in" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}"
      value={valor} onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus={autoFocus}
      aria-label="Código de 6 dígitos" placeholder="000000" required />
  );
}

// Activar la app autenticadora: QR + primer código.
export function Inscribir({ onListo, onCancelar }) {
  const [paso, setPaso] = useState(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { inscribir().then(setPaso).catch((e) => setError(e.message)); }, []);

  async function enviar(e) {
    e.preventDefault(); setError(''); setOcupado(true);
    try { await verificarCodigo(paso.id, codigo); await onListo(); }
    catch (err) { setError(err.message); setCodigo(''); }
    finally { setOcupado(false); }
  }
  if (!paso) return error ? <Aviso tipo="error">{error}</Aviso> : <Cargando texto="Preparando el código…" />;
  return (
    <form onSubmit={enviar} className="form-v">
      <ol className="pasos-mfa">
        <li>Instala Google Authenticator, Microsoft Authenticator o similar en tu celular.</li>
        <li>Abre la app, toca <b>+</b> y escanea este código.</li>
      </ol>
      <div className="qr"><img src={paso.qr} alt="Código QR para la app autenticadora" width="180" height="180" /></div>
      <p className="nota">¿No puedes escanear? Escribe esta clave en la app: <code className="clave">{paso.secreto}</code></p>
      <Campo etiqueta="3. Escribe el código de 6 dígitos que muestra la app">
        <CodigoInput valor={codigo} onCambio={setCodigo} autoFocus={false} />
      </Campo>
      <Aviso tipo="error">{error}</Aviso>
      <div className="acciones">
        {onCancelar && <Boton onClick={onCancelar}>Cancelar</Boton>}
        <Boton tipo="tinta" type="submit" cargando={ocupado} disabled={codigo.length !== 6}>Activar</Boton>
      </div>
    </form>
  );
}

// Pedir el código cuando ya hay una app activada.
export function PedirCodigo({ onListo }) {
  const [factores, setFactores] = useState(null);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { factoresVerificados().then(setFactores).catch((e) => { setError(e.message); setFactores([]); }); }, []);

  async function enviar(e) {
    e.preventDefault(); setError(''); setOcupado(true);
    try { await verificarCodigo(factores[0].id, codigo); await onListo(); }
    catch (err) { setError(err.message); setCodigo(''); }
    finally { setOcupado(false); }
  }
  if (factores === null) return <Cargando />;
  if (!factores.length) return <Inscribir onListo={onListo} />;
  return (
    <form onSubmit={enviar} className="form-v">
      <Campo etiqueta="Código de 6 dígitos de tu app autenticadora">
        <CodigoInput valor={codigo} onCambio={setCodigo} />
      </Campo>
      <Aviso tipo="error">{error}</Aviso>
      <Boton tipo="tinta" type="submit" cargando={ocupado} disabled={codigo.length !== 6}>Confirmar</Boton>
    </form>
  );
}
