import L from 'leaflet';
import type { Ruta } from '../store/tipos';

/**
 * Dibuja las rutas: cada una de su color con un halo blanco debajo para que se
 * distinga sobre el satélite (convención del prototipo de Manuel). Cada tramo es
 * una línea aparte: no se une con una recta lo que no se recorrió andando.
 */

export interface RutaDibujada {
  ruta: Ruta;
  capa: L.FeatureGroup;
  limites: L.LatLngBounds;
}

const PANEL_RUTAS = 'rutas';

export function dibujarRutas(mapa: L.Map, rutas: Ruta[]): RutaDibujada[] {
  if (!mapa.getPane(PANEL_RUTAS)) {
    mapa.createPane(PANEL_RUTAS).style.zIndex = '450'; // encima de las teselas, debajo de los marcadores
  }

  return rutas.map((ruta) => {
    const lineas = ruta.tramos.map((t) => t.map(([lat, lon]) => L.latLng(lat, lon)));
    const comun: L.PolylineOptions = { pane: PANEL_RUTAS, lineCap: 'round', lineJoin: 'round' };
    const halo = L.polyline(lineas, { ...comun, color: '#ffffff', weight: 8, opacity: 0.9, interactive: false });
    const linea = L.polyline(lineas, { ...comun, color: ruta.color, weight: 4, opacity: 1 });
    linea.bindTooltip(ruta.nombre, { sticky: true });

    const capa = L.featureGroup([halo, linea]).addTo(mapa);
    return { ruta, capa, limites: linea.getBounds() };
  });
}

/** Encuadra todas las rutas y el hotel. */
export function encuadrar(mapa: L.Map, limites: L.LatLngBounds[], extra?: L.LatLng): void {
  const total = L.latLngBounds([]);
  for (const l of limites) total.extend(l);
  if (extra) total.extend(extra);
  if (total.isValid()) mapa.fitBounds(total, { padding: [24, 24], maxZoom: 15 });
}
