import { defineConfig } from 'vite';

// Relative Pfade, damit das Spiel unter github.io/<repo>/ läuft.
// figuren.html ist das Figuren-Musterblatt (Entwicklungswerkzeug), läuft aber auch online.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        figuren: 'figuren.html',
        proto3d: 'proto3d.html',
      },
    },
  },
});
