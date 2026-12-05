import type { Punto } from './tipos';

/**
 * Douglas-Peucker en 3D: la distancia de un punto al segmento tiene en cuenta la
 * posición (en metros, con una proyección local) y la altitud. Así se conservan los
 * cambios de pendiente del perfil, no solo la forma en planta.
 * Versión iterativa para no agotar la pila con rutas largas.
 */
export function simplificar(puntos: Punto[], tolerancia: number): Punto[] {
  if (puntos.length <= 2) return puntos.slice();

  const latRef = (puntos[0][0] * Math.PI) / 180;
  const mLat = 111_320;
  const mLon = 111_320 * Math.cos(latRef);
  const xyz = puntos.map(([lat, lon, ele]) => [lon * mLon, lat * mLat, ele] as const);

  const conservar = new Uint8Array(puntos.length);
  conservar[0] = 1;
  conservar[puntos.length - 1] = 1;
  const pila: [number, number][] = [[0, puntos.length - 1]];
  const tol2 = tolerancia * tolerancia;

  while (pila.length > 0) {
    const [ini, fin] = pila.pop()!;
    let maxD = -1;
    let maxI = -1;
    for (let i = ini + 1; i < fin; i++) {
      const d = distancia2AlSegmento(xyz[i], xyz[ini], xyz[fin]);
      if (d > maxD) {
        maxD = d;
        maxI = i;
      }
    }
    if (maxD > tol2) {
      conservar[maxI] = 1;
      pila.push([ini, maxI], [maxI, fin]);
    }
  }

  return puntos.filter((_, i) => conservar[i]);
}

type V = readonly [number, number, number];

function distancia2AlSegmento(p: V, a: V, b: V): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const largo2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
  const t = largo2 === 0 ? 0 : Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / largo2));
  const dx = ap[0] - t * ab[0];
  const dy = ap[1] - t * ab[1];
  const dz = ap[2] - t * ab[2];
  return dx * dx + dy * dy + dz * dz;
}
