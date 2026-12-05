/// <reference lib="webworker" />
/**
 * Service worker: la app funciona sin conexión.
 * - La app, las rutas y las capas de montaña se guardan al instalarla (precache).
 * - Teselas: primero el mapa descargado, luego las ya vistas y, si no, la red
 *   (y se guardan para la próxima vez).
 */
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { CACHE_DESCARGADO, CACHE_VISTAS, esTesela } from './offline/comun';

declare global {
  // Workbox sustituye `self.__WB_MANIFEST` por la lista de archivos al construir.
  interface Window {
    __WB_MANIFEST: (string | { url: string; revision: string | null })[];
  }
}
const sw = self as unknown as ServiceWorkerGlobalScope;

void sw.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

const vistas = new CacheFirst({
  cacheName: CACHE_VISTAS,
  plugins: [
    new CacheableResponsePlugin({ statuses: [200] }),
    new ExpirationPlugin({ maxEntries: 4000, maxAgeSeconds: 60 * 24 * 3600, purgeOnQuotaError: true }),
  ],
});

// Solo las teselas que pinta el mapa (imágenes). Las de «Descargar mapa» las guarda la
// página directamente en su caché y no deben duplicarse aquí.
registerRoute(
  ({ url, request }) => esTesela(url) && request.destination === 'image',
  async (opciones) => {
    const descargada = await caches.open(CACHE_DESCARGADO).then((c) => c.match(opciones.request.url));
    if (descargada) return descargada;
    return vistas.handle(opciones);
  },
);
