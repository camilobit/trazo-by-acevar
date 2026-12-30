import { useState } from 'react';
import { Boton } from './UI.jsx';
import { fecha } from '../lib/formato.js';
import { enlaceInvitacion } from '../lib/invitacion.js';

// El enlace se muestra UNA sola vez: la base guarda solo su huella.
export default function EnlaceInvitacion({ inv, para, onCerrar }) {
  const enlace = enlaceInvitacion(inv.token);
  const [copiado, setCopiado] = useState(false);
  const texto = `Hola, te invito a ${para} en Trazo by ACEVAR.\n1. Abre este enlace: ${enlace}\n2. Entra o crea tu cuenta con ${inv.email}.\nEl enlace es personal y vence el ${fecha(inv.expira)}.`;
  const copiar = async () => { try { await navigator.clipboard.writeText(enlace); setCopiado(true); } catch { setCopiado(false); } };
  return (
    <div className="enlace-inv" role="status">
      <b>Enlace para {inv.email}</b>
      <code>{enlace}</code>
      <div className="fila-b">
        <Boton onClick={copiar} icono="enlace">{copiado ? 'Copiado' : 'Copiar enlace'}</Boton>
        <a className="b b--tinta" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">Enviar por WhatsApp</a>
        {onCerrar && <Boton onClick={onCerrar}>Listo</Boton>}
      </div>
      <p className="nota">Envíalo solo a esa persona. Funciona una vez, con una cuenta de ese mismo correo, y vence en 14 días. No se vuelve a mostrar: si se pierde, genera uno nuevo.</p>
    </div>
  );
}
