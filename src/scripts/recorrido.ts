// Recorrido 3D con Gaussian Splatting.
// La librería (y three.js) se descargan SOLO cuando el visitante pulsa "Recorrer en 3D".

function soportaWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

document.querySelectorAll<HTMLElement>('[data-recorrido]').forEach((raiz) => {
  const boton = raiz.querySelector<HTMLButtonElement>('[data-iniciar]');
  const velo = raiz.querySelector<HTMLElement>('[data-velo]')!;
  const lienzo = raiz.querySelector<HTMLElement>('[data-lienzo]')!;
  const estado = raiz.querySelector<HTMLElement>('[data-estado]')!;
  const url = raiz.dataset.splat!;
  const camara = raiz.dataset.camara ? JSON.parse(raiz.dataset.camara) : null;

  const avisar = (txt: string) => { estado.hidden = false; estado.textContent = txt; };

  boton?.addEventListener('click', async () => {
    if (!soportaWebGL2()) {
      avisar('Este dispositivo no permite el recorrido 3D. Mira las fotos y el video del proyecto.');
      return;
    }
    boton.disabled = true;
    avisar('Cargando el modelo 3D…');
    try {
      const GS = await import('@mkkellogg/gaussian-splats-3d');
      velo.hidden = true;
      const visor = new GS.Viewer({
        rootElement: lienzo,
        // Sin memoria compartida: no exige cabeceras COOP/COEP en el servidor.
        sharedMemoryForWorkers: false,
        cameraUp: camara?.arriba ?? [0, -1, 0],
        initialCameraPosition: camara?.posicion ?? [0, 0, 4],
        initialCameraLookAt: camara?.mirar ?? [0, 0, 0],
      });
      const progresivo = /\.(k?splat)(\?|$)/i.test(url);
      await visor.addSplatScene(url, { showLoadingUI: true, progressiveLoad: progresivo, splatAlphaRemovalThreshold: 5 });
      visor.start();
      estado.hidden = true;
    } catch (err) {
      console.error(err);
      velo.hidden = false;
      boton.disabled = false;
      avisar('No se pudo cargar el recorrido. Revisa tu conexión e inténtalo de nuevo.');
    }
  });
});

// Videos de YouTube o Vimeo: el reproductor se carga solo al pulsar (no pesa al abrir la página).
document.querySelectorAll<HTMLElement>('[data-embed]').forEach((raiz) => {
  raiz.querySelector('[data-ver-video]')?.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = raiz.dataset.embed!;
    f.title = 'Recorrido en video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0';
    raiz.innerHTML = '';
    raiz.appendChild(f);
  });
});
