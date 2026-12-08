// Comparador antes / después: el control es un <input type="range"> invisible
// encima de las fotos, así funciona con mouse, dedo y teclado sin código extra.
document.querySelectorAll<HTMLElement>('[data-ad]').forEach((raiz) => {
  const rango = raiz.querySelector<HTMLInputElement>('input[type="range"]');
  if (!rango) return;
  const mover = () => raiz.style.setProperty('--pos', `${rango.value}%`);
  rango.addEventListener('input', mover);
  mover();
});
