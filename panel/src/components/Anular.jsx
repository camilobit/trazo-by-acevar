import { useState } from 'react';
import { rpc } from '../lib/api.js';
import { Aviso, Boton, Campo, Modal } from './UI.jsx';

// Anula un pago o un costo con motivo. El registro se conserva tachado y queda en la auditoría.
export default function Anular({ registro, tipo, rpcNombre, descripcion, onCerrar, onListo }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!registro) return null;
  const cerrar = () => { setMotivo(''); setError(''); onCerrar(); };

  async function anular() {
    setError('');
    if (motivo.trim().length < 5) return setError('Escribe el motivo (mínimo 5 caracteres).');
    setOcupado(true);
    try { await rpc(rpcNombre, { p_id: registro.id, p_motivo: motivo.trim() }); await onListo(); cerrar(); }
    catch (e) { setError(e.message); } finally { setOcupado(false); }
  }
  return (
    <Modal titulo={`Anular ${tipo}`} abierto onCerrar={cerrar} ancho={480}
      pie={<><Boton onClick={cerrar}>Cancelar</Boton><Boton tipo="peligro" onClick={anular} cargando={ocupado}>Anular {tipo}</Boton></>}>
      <p><b>{descripcion}</b></p>
      <p className="nota">Deja de sumar en los totales, pero se conserva tachado en la lista con tu nombre, la fecha y el motivo. No se puede deshacer.</p>
      <Campo etiqueta="Motivo"><textarea rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder={tipo === 'pago' ? 'Ej.: el banco devolvió la consignación' : 'Ej.: se registró en la obra equivocada'} /></Campo>
      <Aviso tipo="error">{error}</Aviso>
    </Modal>
  );
}
