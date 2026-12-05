import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas en navegador real sobre la versión compilada (la misma que se publica),
 * en ancho de móvil y de PC. Necesitan conexión: cargan teselas reales.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173/potes-tracker/',
    locale: 'es-ES',
    // Sin service worker, salvo en las pruebas de «sin conexión» (offline.spec.ts):
    // si no, sirve sus copias y las pruebas no ven los cambios que simulan.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'movil', use: { ...devices['Pixel 7'] } },
    { name: 'pc', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/potes-tracker/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
