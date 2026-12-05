import { distancia } from '../gpx/geo';
import type { Punto } from '../gpx/tipos';
import type { Sitio, SitioEnRuta } from './tipos';

/**
 * Cálculos de cercanía entre rutas y sitios de las capas:
 * - qué fuentes y refugios hay junto a una ruta y en qué km;
 * - qué pueblo (o el hotel) hay junto al inicio o al final.
 */

/** Proyección local en metros (suficiente para distancias de cientos de metros). */
function proyectar(lat0: number) {
  const mLat = 111_320;
  const mLon = 111_320 * Math.cos((lat0 * Math.PI) / 180);
  return (lat: number, lon: number): [number, number] => [lon * mLon, lat * mLat];
}

/**
 * Sitios a menos de `maximo` metros del trazado, con el km del punto del trazado
 * más cercano. Ordenados por km.
 */
export function sitiosEnRuta(
  tramos: Punto[][],
  sitios: { capa: SitioEnRuta['capa']; sitio: Sitio }[],
  maximo: number,
): SitioEnRuta[] {
  const todos = tramos.flat();
  if (todos.length === 0) return [];
  const xy = proyectar(todos[0][0]);

  // Segmentos con su km de inicio.
  const segmentos: { a: [number, number]; b: [number, number]; km: number; largo: number }[] = [];
  let km = 0;
  for (const tramo of tramos) {
    for (let i = 1; i < tramo.length; i++) {
      const largo = distancia(tramo[i - 1][0], tramo[i - 1][1], tramo[i][0], tramo[i][1]);
      segmentos.push({ a: xy(tramo[i - 1][0], tramo[i - 1][1]), b: xy(tramo[i][0], tramo[i][1]), km, largo });
      km += largo / 1000;
    }
  }

  // Descarte rápido: caja de la ruta ampliada.
  const lats = todos.map((p) => p[0]);
  const lons = todos.map((p) => p[1]);
  const margen = maximo / 111_000 + 0.001;
  const dentroDeCaja = (s: Sitio) =>
    s.lat > Math.min(...lats) - margen &&
    s.lat < Math.max(...lats) + margen &&
    s.lon > Math.min(...lons) - margen * 1.5 &&
    s.lon < Math.max(...lons) + margen * 1.5;

  const resultado: SitioEnRuta[] = [];
  for (const { capa, sitio } of sitios) {
    if (!dentroDeCaja(sitio)) continue;
    const p = xy(sitio.lat, sitio.lon);
    let mejor = Infinity;
    let kmMejor = 0;
    for (const s of segmentos) {
      const [d, f] = distanciaASegmento(p, s.a, s.b);
      if (d < mejor) {
        mejor = d;
        kmMejor = s.km + (f * s.largo) / 1000;
      }
    }
    if (mejor <= maximo) {
      resultado.push({ capa, id: sitio.id, km: Math.round(kmMejor * 10) / 10, distancia: Math.round(mejor) });
    }
  }
  return resultado.sort((x, y) => x.km - y.km);
}

/** Distancia de p al segmento ab y fracción (0–1) del punto más cercano. */
function distanciaASegmento(p: [number, number], a: [number, number], b: [number, number]): [number, number] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const f = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return [Math.hypot(p[0] - (a[0] + f * dx), p[1] - (a[1] + f * dy)), f];
}

export interface LugarCercano {
  nombre: string;
  /** Distancia en metros. */
  distancia: number;
}

/**
 * Pueblo más cercano a un punto. Los sitios con prioridad (el hotel) ganan si están
 * a menos de `radioPrioridad` metros.
 */
export function lugarMasCercano(
  lat: number,
  lon: number,
  pueblos: Sitio[],
  prioritarios: { nombre: string; lat: number; lon: number }[] = [],
  radioPrioridad = 400,
): LugarCercano | null {
  for (const p of prioritarios) {
    const d = distancia(lat, lon, p.lat, p.lon);
    if (d <= radioPrioridad) return { nombre: p.nombre, distancia: Math.round(d) };
  }
  let mejor: LugarCercano | null = null;
  for (const p of pueblos) {
    if (!p.t.name) continue;
    const d = distancia(lat, lon, p.lat, p.lon);
    if (!mejor || d < mejor.distancia) mejor = { nombre: p.t.name, distancia: Math.round(d) };
  }
  return mejor;
}
