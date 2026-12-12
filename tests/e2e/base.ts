import { readFileSync } from 'node:fs';
import { test as base } from '@playwright/test';
import type { ArchivoRutas } from '../../src/store/tipos';

/**
 * Las pruebas usan siempre las dos rutas de siempre (Fuente Dé → Cosgaya y Congarna → Potes),
 * aunque la app tenga muchas más: así añadir rutas no rompe las pruebas.
 */
const RUTAS_DE_PRUEBA = ['fuente-de-cosgaya', 'hacia-potes'];

export const test = base.extend<{ rutasDePrueba: void }>({
  rutasDePrueba: [
    async ({ context }, use) => {
      const archivo = JSON.parse(readFileSync('public/data/rutas.procesadas.json', 'utf8')) as ArchivoRutas;
      archivo.rutas = archivo.rutas.filter((r) => RUTAS_DE_PRUEBA.includes(r.id));
      await context.route('**/data/rutas.procesadas.json', (r) => r.fulfill({ json: archivo }));
      // Las pruebas nunca tocan el Supabase de verdad: sin rutas quitadas, sin cuenta
      // (las de fotos ponen su propio Supabase de mentira, que manda sobre esto).
      await context.route('https://*.supabase.co/**', (r) =>
        /\/rest\/v1\/(rutas_quitadas|sitios|nombres_rutas)/.test(r.request().url()) ? r.fulfill({ json: [] }) : r.abort(),
      );
      await use();
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
export type { Page, Route, TestInfo } from '@playwright/test';
