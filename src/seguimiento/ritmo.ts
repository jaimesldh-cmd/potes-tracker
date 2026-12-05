import { distancia } from '../gpx/geo';
import type { Punto } from '../gpx/tipos';

/**
 * Ritmo del grupo, sacado de sus propios GPX (los que tienen hora):
 *   segundos = llano · metros + subida · metros de subida + bajada · metros de bajada
 * Se ajusta por mínimos cuadrados sobre trozos de unos 250 m andando (sin pausas).
 * Si no hay datos suficientes o salen valores raros, se usan unos por defecto.
 */

export interface Ritmo {
  /** Segundos por metro en llano. */
  llano: number;
  /** Segundos extra por metro de subida. */
  subida: number;
  /** Segundos extra por metro de bajada. */
  bajada: number;
  /** De dónde sale: los GPX del grupo o los valores por defecto. */
  origen: 'grupo' | 'por-defecto';
}

/** 4 km/h en llano, +600 m/h de subida y +1.800 m/h de bajada como coste extra. */
export const RITMO_POR_DEFECTO: Ritmo = { llano: 0.9, subida: 6, bajada: 2, origen: 'por-defecto' };

const TROZO = 250;
const MINIMO_TROZOS = 8;
/** Un intervalo con menos de esta velocidad, o más largo que esto, es parada. */
const VELOCIDAD_PARADO = 0.3;
const HUECO_MAXIMO = 60;

interface Trozo {
  metros: number;
  subida: number;
  bajada: number;
  segundos: number;
}

export function tiempoEstimado(r: Ritmo, metros: number, subida: number, bajada: number): number {
  return r.llano * metros + r.subida * subida + r.bajada * bajada;
}

export function trozos(tramos: Punto[][]): Trozo[] {
  const salida: Trozo[] = [];
  for (const tramo of tramos) {
    let actual: Trozo = { metros: 0, subida: 0, bajada: 0, segundos: 0 };
    for (let i = 1; i < tramo.length; i++) {
      const [la1, lo1, e1, t1] = tramo[i - 1];
      const [la2, lo2, e2, t2] = tramo[i];
      if (t1 === null || t2 === null) continue;
      const dt = t2 - t1;
      const d = distancia(la1, lo1, la2, lo2);
      if (dt <= 0 || dt > HUECO_MAXIMO || d / dt < VELOCIDAD_PARADO) continue;
      actual.metros += d;
      actual.segundos += dt;
      if (e2 > e1) actual.subida += e2 - e1;
      else actual.bajada += e1 - e2;
      if (actual.metros >= TROZO) {
        salida.push(actual);
        actual = { metros: 0, subida: 0, bajada: 0, segundos: 0 };
      }
    }
  }
  return salida;
}

export function calcularRitmo(rutas: { tramos: Punto[][] }[]): Ritmo {
  const datos = rutas.flatMap((r) => trozos(r.tramos));
  if (datos.length < MINIMO_TROZOS) return RITMO_POR_DEFECTO;

  // Se prueban todas las combinaciones con llano y se queda la mejor sin coeficientes negativos.
  const columnas: (keyof Omit<Trozo, 'segundos'>)[] = ['metros', 'subida', 'bajada'];
  let mejor: { coef: number[]; error: number } | null = null;
  for (const usar of [[0, 1, 2], [0, 1], [0, 2], [0]]) {
    const coef = minimosCuadrados(
      datos.map((d) => usar.map((c) => d[columnas[c]])),
      datos.map((d) => d.segundos),
    );
    if (!coef || coef.some((c) => c < 0)) continue;
    const completo = [0, 0, 0];
    usar.forEach((c, i) => (completo[c] = coef[i]));
    const error = datos.reduce((s, d) => {
      const e = completo[0] * d.metros + completo[1] * d.subida + completo[2] * d.bajada - d.segundos;
      return s + e * e;
    }, 0);
    if (!mejor || error < mejor.error - 1e-9) mejor = { coef: completo, error };
  }
  if (!mejor) return RITMO_POR_DEFECTO;
  const [llano, subida, bajada] = mejor.coef;
  // Entre 1,5 y 8 km/h en llano; si no, algo ha ido mal.
  if (llano < 0.45 || llano > 2.4) return RITMO_POR_DEFECTO;
  return { llano, subida, bajada, origen: 'grupo' };
}

/** Resuelve las ecuaciones normales (pocas columnas). null si el sistema es singular. */
function minimosCuadrados(x: number[][], y: number[]): number[] | null {
  const n = x[0].length;
  const a = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  x.forEach((fila, k) => {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) a[i][j] += fila[i] * fila[j];
      a[i][n] += fila[i] * y[k];
    }
  });
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(a[k][i]) > Math.abs(a[p][i])) p = k;
    if (Math.abs(a[p][i]) < 1e-9) return null;
    [a[i], a[p]] = [a[p], a[i]];
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = a[k][i] / a[i][i];
      for (let j = i; j <= n; j++) a[k][j] -= f * a[i][j];
    }
  }
  return a.map((fila, i) => fila[n] / fila[i]);
}
