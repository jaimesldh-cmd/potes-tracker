import { distancia } from '../gpx/geo';
import type { Ruta } from '../store/tipos';

/** Punto del perfil: km recorridos, altitud y posición. */
export interface PuntoPerfil {
  km: number;
  ele: number;
  lat: number;
  lon: number;
  tramo: number;
}

/**
 * Puntos del perfil de altitud. Los km siguen de un tramo al siguiente sin contar el
 * salto entre ellos (teleférico, coche), igual que la distancia de la ruta.
 */
export function puntosPerfil(ruta: Ruta): PuntoPerfil[] {
  const puntos: PuntoPerfil[] = [];
  let km = 0;
  ruta.tramos.forEach((tramo, t) => {
    tramo.forEach(([lat, lon, ele], i) => {
      if (i > 0) km += distancia(tramo[i - 1][0], tramo[i - 1][1], lat, lon) / 1000;
      puntos.push({ km, ele, lat, lon, tramo: t });
    });
  });
  return puntos;
}

/** Altitud y posición en un km concreto, interpolando entre los dos puntos vecinos. */
export function enKm(puntos: PuntoPerfil[], km: number): PuntoPerfil {
  if (km <= puntos[0].km) return puntos[0];
  const ultimo = puntos[puntos.length - 1];
  if (km >= ultimo.km) return ultimo;
  let a = 0;
  let b = puntos.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (puntos[m].km <= km) a = m;
    else b = m;
  }
  const p = puntos[a];
  const q = puntos[b];
  if (q.tramo !== p.tramo || q.km === p.km) return p;
  const f = (km - p.km) / (q.km - p.km);
  return {
    km,
    ele: p.ele + f * (q.ele - p.ele),
    lat: p.lat + f * (q.lat - p.lat),
    lon: p.lon + f * (q.lon - p.lon),
    tramo: p.tramo,
  };
}

/** Paso «bonito» para las marcas de un eje: el menor de la lista que deja como mucho `maximo` marcas. */
export function pasoEje(rango: number, maximo: number, pasos: number[]): number {
  return pasos.find((p) => rango / p <= maximo) ?? pasos[pasos.length - 1];
}

/** Trozos del trazado desde el inicio hasta un km (uno por tramo), para pintar lo ya andado. */
export function lineasHastaKm(puntos: PuntoPerfil[], km: number): [number, number][][] {
  const lineas: [number, number][][] = [];
  let actual: [number, number][] = [];
  let tramo = -1;
  for (const p of puntos) {
    if (p.km > km) break;
    if (p.tramo !== tramo) {
      if (actual.length) lineas.push(actual);
      actual = [];
      tramo = p.tramo;
    }
    actual.push([p.lat, p.lon]);
  }
  const fin = enKm(puntos, km);
  if (fin.tramo === tramo) actual.push([fin.lat, fin.lon]);
  if (actual.length) lineas.push(actual);
  return lineas;
}
