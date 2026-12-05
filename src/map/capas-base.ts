import L from 'leaflet';
import { ZOOM_MAXIMO } from '../config';

/**
 * Mapas base. URL y condiciones comprobadas el 5 dic 2026 (ver README, «Mapas base»).
 *
 * - IGN (PNOA y MTN): WMTS con licencia CC BY 4.0. La atribución sigue el formato
 *   «<producto> CC BY 4.0 <productor>» que indica la licencia del IGN y que figura
 *   en el GetCapabilities de cada servicio (scne.es / ign.es).
 * - OpenStreetMap: política de teselas de la OSMF. Prohibido descargar zonas para
 *   usar sin conexión (lo tendremos en cuenta en la fase 5, offline).
 * - OpenTopoMap: CC BY-SA. Piden no sobrecargar el servidor con descargas masivas.
 * - Esri World Imagery: alternativa al PNOA. Términos sin verificar (ver README).
 */

export interface CapaBase {
  id: string;
  nombre: string;
  capa: L.TileLayer;
}

/** URL de una tesela WMTS del IGN en la malla GoogleMapsCompatible (EPSG:3857). */
function urlWmtsIgn(servicio: string, capa: string): string {
  return (
    `https://www.ign.es/wmts/${servicio}?service=WMTS&request=GetTile&version=1.0.0` +
    `&layer=${capa}&style=default&tilematrixset=GoogleMapsCompatible` +
    `&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg`
  );
}

const IGN = '<a href="https://www.ign.es" target="_blank" rel="noopener">ign.es</a>';
const SCNE = '<a href="https://www.scne.es" target="_blank" rel="noopener">scne.es</a>';
const CC_BY =
  '<a href="https://creativecommons.org/licenses/by/4.0/deed.es" target="_blank" rel="noopener">CC BY 4.0</a>';
const OSM =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a>';

export function crearCapasBase(): CapaBase[] {
  // crossOrigin: las teselas se piden con CORS (todos los servidores lo permiten) para
  // poder guardarlas sin conexión sin que ocupen de más.
  const comunes: L.TileLayerOptions = { maxZoom: ZOOM_MAXIMO, crossOrigin: true };

  return [
    {
      id: 'pnoa',
      nombre: 'Satélite (PNOA · IGN)',
      capa: L.tileLayer(urlWmtsIgn('pnoa-ma', 'OI.OrthoimageCoverage'), {
        ...comunes,
        maxNativeZoom: 19,
        attribution: `Ortofoto PNOA ${CC_BY} ${SCNE}`,
      }),
    },
    {
      id: 'esri',
      nombre: 'Satélite (Esri)',
      capa: L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          ...comunes,
          maxNativeZoom: 19,
          attribution:
            'Imágenes © Esri, Maxar, Earthstar Geographics y la comunidad de usuarios de GIS',
        },
      ),
    },
    {
      id: 'mtn',
      nombre: 'Topográfico (MTN · IGN)',
      capa: L.tileLayer(urlWmtsIgn('mapa-raster', 'MTN'), {
        ...comunes,
        maxNativeZoom: 19,
        attribution: `Mapa MTN ${CC_BY} ${IGN}`,
      }),
    },
    {
      id: 'opentopomap',
      nombre: 'Curvas de nivel (OpenTopoMap)',
      capa: L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        ...comunes,
        subdomains: 'abc',
        maxNativeZoom: 17,
        attribution: `Datos: ${OSM}, SRTM · Estilo: © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/deed.es" target="_blank" rel="noopener">CC BY-SA</a>)`,
      }),
    },
    {
      id: 'osm',
      nombre: 'Calles (OpenStreetMap)',
      capa: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        ...comunes,
        maxNativeZoom: 19,
        attribution: OSM,
      }),
    },
  ];
}

/** Satélite por defecto, como pidió Manuel. */
export const CAPA_POR_DEFECTO = 'pnoa';
