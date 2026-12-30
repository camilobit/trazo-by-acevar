// Formulario de visita técnica.
// Con Supabase configurado: guarda la solicitud. Sin Supabase: abre WhatsApp con el mensaje.
const form = document.querySelector<HTMLFormElement>('[data-form]');

if (form) {
  const msg = form.querySelector<HTMLElement>('[data-msg]')!;
  const boton = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const { supabaseUrl, supabaseKey, whatsapp } = form.dataset;

  // Si viene de la calculadora (/contacto?calculo=...), precarga el mensaje.
  const calculo = new URLSearchParams(location.search).get('calculo');
  const area = form.querySelector<HTMLTextAreaElement>('textarea[name="mensaje"]')!;
  if (calculo && !area.value) area.value = `Hice este cálculo en el sitio: ${calculo.slice(0, 300)}.`;

  const mostrar = (tipo: 'ok' | 'error', texto: string) => {
    msg.hidden = false; msg.dataset.tipo = tipo; msg.textContent = texto;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form)) as Record<string, string>;
    // Campo trampa: una persona no lo ve; un bot lo llena. Se finge éxito sin enviar nada.
    if (d.sitio_web) { form.reset(); return mostrar('ok', 'Recibimos tu solicitud. Te escribimos al celular para acordar la visita.'); }
    const tel = (d.telefono || '').replace(/[^\d+]/g, '');
    if (!d.nombre?.trim()) return mostrar('error', 'Escribe tu nombre.');
    if (tel.replace(/\D/g, '').length < 7) return mostrar('error', 'Escribe un número de celular válido.');
    if (!d.acepto) return mostrar('error', 'Para responderte necesitamos tu autorización de tratamiento de datos.');

    const texto = `Hola, soy ${d.nombre.trim()} (${d.ciudad}). Necesito: ${d.servicio}.${d.mensaje ? ` ${d.mensaje.trim()}` : ''} Mi celular: ${tel}`;

    if (supabaseUrl && supabaseKey) {
      boton.disabled = true;
      try {
        const r = await fetch(`${supabaseUrl}/rest/v1/solicitudes`, {
          method: 'POST',
          // Esquema `obras` de la base de Trazo. La solicitud llega a la empresa del sitio.
          headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}`, 'Content-Type': 'application/json', 'Content-Profile': 'obras', Prefer: 'return=minimal' },
          body: JSON.stringify({
            nombre: d.nombre.trim().slice(0, 120), telefono: tel.slice(0, 20), ciudad: d.ciudad,
            servicio: d.servicio, mensaje: (d.mensaje || '').trim().slice(0, 2000), origen: location.pathname + location.search,
          }),
        });
        if (!r.ok) {
          const cuerpo = await r.json().catch(() => ({}));
          if (/DEMASIADOS_INTENTOS/.test(String(cuerpo?.message || ''))) {
            return mostrar('ok', 'Ya recibimos tu solicitud. Te escribimos pronto al celular.');
          }
          throw new Error(String(r.status));
        }
        form.reset();
        mostrar('ok', 'Recibimos tu solicitud. Te escribimos al celular para acordar la visita.');
      } catch {
        mostrar('error', whatsapp ? 'No se pudo enviar. Te abrimos WhatsApp para que nos escribas directo.' : 'No se pudo enviar. Inténtalo de nuevo en un momento.');
        if (whatsapp) window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
      } finally {
        boton.disabled = false;
      }
      return;
    }

    if (whatsapp) {
      window.open(`https://wa.me/${whatsapp}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
      mostrar('ok', 'Abrimos WhatsApp con tu mensaje listo. Solo dale enviar.');
    } else {
      mostrar('error', 'Falta configurar el número de WhatsApp o Supabase (ver .env.example).');
    }
  });
}
