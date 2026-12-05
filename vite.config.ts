/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages sirve la app en https://jaimesldh-cmd.github.io/potes-tracker/
// Versión que se ve al final del menú: el commit publicado (en GitHub) y la fecha.
const VERSION = `${process.env.GITHUB_SHA?.slice(0, 7) ?? 'local'} · ${new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' })}`;

export default defineConfig({
  base: '/potes-tracker/',
  define: { __VERSION__: JSON.stringify(VERSION) },
  plugins: [
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      // Los iconos ya entran por globPatterns.
      includeManifestIcons: false,
      injectManifest: {
        // La app, las rutas y las capas de montaña, para usarlas sin conexión.
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      manifest: {
        name: 'Potes Tracker',
        short_name: 'Potes',
        description: 'Rutas de senderismo del grupo en Liébana y Picos de Europa.',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f4f1e8',
        theme_color: '#1f3d2b',
        icons: [
          { src: 'iconos/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'iconos/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'iconos/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    // Las pruebas de navegador (tests/e2e) las ejecuta Playwright, no Vitest.
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'tests/unit/**/*.test.ts'],
  },
});
