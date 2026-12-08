// Configuración de Astro. Cambia `site` cuando tengas el dominio definitivo:
// se usa para el sitemap, las URLs canónicas y las vistas previas al compartir.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://ingenieria.acevargroup.com',
  integrations: [sitemap()],
  build: { inlineStylesheets: 'auto' },
  vite: {
    // El visor 3D solo se descarga en la página del proyecto y al pulsar el botón.
    optimizeDeps: { exclude: ['@mkkellogg/gaussian-splats-3d'] },
  },
});
