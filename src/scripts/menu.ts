// Menú móvil de la cabecera.
const boton = document.querySelector<HTMLButtonElement>('[data-menu]');
const nav = document.getElementById('nav');
if (boton && nav) {
  const fijar = (abierto: boolean) => {
    nav.dataset.abierto = String(abierto);
    boton.setAttribute('aria-expanded', String(abierto));
    boton.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
  };
  boton.addEventListener('click', () => fijar(nav.dataset.abierto !== 'true'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fijar(false); });
}
