/** Nombres compartidos por la app y el service worker. */

/** Teselas descargadas a propósito con «Descargar mapa de Picos». No caducan. */
export const CACHE_DESCARGADO = 'potes-mapa-descargado';
/** Teselas vistas con conexión: se guardan solas y caducan. */
export const CACHE_VISTAS = 'potes-teselas-vistas';

/** Servidores de teselas de los mapas base. */
export const SERVIDORES_TESELAS = ['www.ign.es', 'server.arcgisonline.com', 'tile.opentopomap.org', 'tile.openstreetmap.org'];

export function esTesela(url: URL): boolean {
  return SERVIDORES_TESELAS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`)) &&
    (url.hostname !== 'www.ign.es' || url.pathname.startsWith('/wmts/'));
}
