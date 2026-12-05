import { distancia } from './geo';
import { ErrorGpx, leerGpx } from './parser';
import { simplificar } from './simplificar';
import type { Estadisticas, Pausa, Punto, PuntoGpx, TrazadoProcesado } from './tipos';

/**
 * Limpieza y estadísticas de un GPX (sección 5 del CLAUDE.md).
 *
 * 1. Quitar puntos imposibles (velocidad > velocidadMaxima respecto al último bueno).
 * 2. Partir en tramos donde hay un salto de distancia sin puntos (teleférico, coche).
 * 3. Detectar pausas: huecos de tiempo largos y ratos largos sin moverse.
 * 4. Tiempo en movimiento: intervalos con velocidad suavizada por encima del umbral,
 *    sin contar las pausas.
 * 5. Desnivel: altitud suavizada con mediana móvil y acumulada con histéresis.
 * 6. Simplificar con Douglas-Peucker conservando la altitud.
 */

export interface OpcionesProcesado {
  /** Velocidad máxima creíble entre dos puntos, en m/s. */
  velocidadMaxima: number;
  /** Salto entre dos puntos seguidos a partir del cual se abre un tramo nuevo, en m. */
  saltoTramo: number;
  /** Duración mínima de una pausa, en s. */
  pausaMinima: number;
  /** Umbral de velocidad para contar como en movimiento, en m/s. */
  velocidadMovimiento: number;
  /** Media anchura de la ventana para suavizar la velocidad, en s. */
  ventanaVelocidad: number;
  /** Número de puntos de la mediana móvil de la altitud (impar). */
  ventanaAltitud: number;
  /** Histéresis del desnivel, en m. */
  histeresis: number;
  /** Tolerancia de Douglas-Peucker, en m. */
  toleranciaSimplificado: number;
}

export const OPCIONES_POR_DEFECTO: OpcionesProcesado = {
  velocidadMaxima: 8,
  saltoTramo: 500,
  pausaMinima: 5 * 60,
  // Calibrado con los GPX de data/gpx (ver tests): dan los valores de referencia
  // del CLAUDE.md con margen.
  velocidadMovimiento: 0.3,
  ventanaVelocidad: 10,
  ventanaAltitud: 5,
  histeresis: 3,
  toleranciaSimplificado: 4,
};

/** Lee y procesa el texto de un GPX. */
export function procesarGpx(xml: string, opciones: Partial<OpcionesProcesado> = {}): TrazadoProcesado {
  const op = { ...OPCIONES_POR_DEFECTO, ...opciones };
  const gpx = leerGpx(xml);

  const limpios = gpx.segmentos.map((s) => quitarPuntosImposibles(s, op.velocidadMaxima)).filter((s) => s.length > 0);
  const tramosGpx = limpios.flatMap((s) => partirEnTramos(s, op.saltoTramo));
  const todos = tramosGpx.flat();
  if (todos.length < 2) throw new ErrorGpx('El GPX no tiene puntos suficientes para formar una ruta.');

  const t0 = todos.find((p) => p.t !== null)?.t ?? null;
  const conHoras = t0 !== null && todos.every((p) => p.t !== null);

  // Altitud suavizada, tramo a tramo.
  const altitudes = tramosGpx.map((tramo) => suavizarAltitud(tramo, op.ventanaAltitud));

  let distanciaTotal = 0;
  let subida = 0;
  let bajada = 0;
  for (let k = 0; k < tramosGpx.length; k++) {
    const tramo = tramosGpx[k];
    for (let i = 1; i < tramo.length; i++) {
      distanciaTotal += distancia(tramo[i - 1].lat, tramo[i - 1].lon, tramo[i].lat, tramo[i].lon);
    }
    const [s, b] = desnivelConHisteresis(altitudes[k], op.histeresis);
    subida += s;
    bajada += b;
  }

  const todasAltitudes = altitudes.flat();
  let tiempoTotal: number | null = null;
  let tiempoMovimiento: number | null = null;
  let pausas: Pausa[] = [];
  if (conHoras) {
    const tiempo = calcularTiempos(tramosGpx, t0!, op);
    tiempoTotal = (todos[todos.length - 1].t! - t0!) / 1000;
    tiempoMovimiento = tiempo.movimiento;
    pausas = tiempo.pausas;
  }

  const tramos: Punto[][] = tramosGpx.map((tramo, k) => {
    const puntos: Punto[] = tramo.map((p, i) => [
      redondear(p.lat, 6),
      redondear(p.lon, 6),
      redondear(altitudes[k][i], 1),
      conHoras ? Math.round((p.t! - t0!) / 1000) : null,
    ]);
    return simplificar(puntos, op.toleranciaSimplificado).map(
      ([lat, lon, ele, t]): Punto => [redondear(lat, 5), redondear(lon, 5), ele, t],
    );
  });

  const estadisticas: Estadisticas = {
    distancia: Math.round(distanciaTotal),
    desnivelPositivo: Math.round(subida),
    desnivelNegativo: Math.round(bajada),
    altitudMinima: Math.round(Math.min(...todasAltitudes)),
    altitudMaxima: Math.round(Math.max(...todasAltitudes)),
    tiempoTotal: tiempoTotal === null ? null : Math.round(tiempoTotal),
    tiempoMovimiento: tiempoMovimiento === null ? null : Math.round(tiempoMovimiento),
    pausas,
  };

  return { fecha: gpx.fecha, nombreGpx: gpx.nombre, tramos, estadisticas };
}

/** Quita los puntos a los que habría que llegar a más de velocidadMaxima desde el último bueno. */
export function quitarPuntosImposibles(puntos: PuntoGpx[], velocidadMaxima: number): PuntoGpx[] {
  const buenos: PuntoGpx[] = [];
  let descartadosSeguidos = 0;
  for (const p of puntos) {
    const ultimo = buenos[buenos.length - 1];
    if (ultimo && ultimo.t !== null && p.t !== null) {
      const dt = (p.t - ultimo.t) / 1000;
      const d = distancia(ultimo.lat, ultimo.lon, p.lat, p.lon);
      // Si dt es 0 o negativo, solo se acepta si es prácticamente el mismo sitio.
      const imposible = dt <= 0 ? d > 5 : d / dt > velocidadMaxima;
      // Tras muchos descartes seguidos, el malo era el último aceptado: se acepta el nuevo.
      if (imposible && descartadosSeguidos < 10) {
        descartadosSeguidos++;
        continue;
      }
    }
    descartadosSeguidos = 0;
    buenos.push(p);
  }
  return buenos;
}

/**
 * Parte la secuencia donde hay un salto de distancia sin puntos. Solo en tracks
 * grabados (con hora): una ruta dibujada a mano puede tener puntos muy separados.
 */
export function partirEnTramos(puntos: PuntoGpx[], saltoTramo: number): PuntoGpx[][] {
  const tramos: PuntoGpx[][] = [];
  let actual: PuntoGpx[] = [];
  for (const p of puntos) {
    const ultimo = actual[actual.length - 1];
    const grabado = ultimo?.t != null && p.t !== null;
    if (ultimo && grabado && distancia(ultimo.lat, ultimo.lon, p.lat, p.lon) > saltoTramo) {
      tramos.push(actual);
      actual = [];
    }
    actual.push(p);
  }
  if (actual.length > 0) tramos.push(actual);
  // Un tramo de un solo punto no se puede dibujar ni medir.
  return tramos.filter((t) => t.length > 1);
}

/** Mediana móvil de la altitud. Los puntos sin altitud toman la del vecino más cercano. */
export function suavizarAltitud(puntos: PuntoGpx[], ventana: number): number[] {
  const crudas = rellenarAltitudes(puntos);
  const media = Math.floor(ventana / 2);
  return crudas.map((_, i) => {
    const desde = Math.max(0, i - media);
    const hasta = Math.min(crudas.length, i + media + 1);
    const trozo = crudas.slice(desde, hasta).sort((a, b) => a - b);
    const m = trozo.length >> 1;
    return trozo.length % 2 ? trozo[m] : (trozo[m - 1] + trozo[m]) / 2;
  });
}

function rellenarAltitudes(puntos: PuntoGpx[]): number[] {
  const primera = puntos.find((p) => p.ele !== null)?.ele ?? 0;
  let anterior = primera;
  return puntos.map((p) => {
    if (p.ele !== null) anterior = p.ele;
    return anterior;
  });
}

/**
 * Acumula subida y bajada con histéresis: solo cuenta un cambio cuando la altitud
 * se aleja más de `umbral` metros del último punto de referencia.
 */
export function desnivelConHisteresis(altitudes: number[], umbral: number): [subida: number, bajada: number] {
  if (altitudes.length === 0) return [0, 0];
  let subida = 0;
  let bajada = 0;
  let referencia = altitudes[0];
  for (const a of altitudes) {
    const dif = a - referencia;
    if (dif >= umbral) {
      subida += dif;
      referencia = a;
    } else if (dif <= -umbral) {
      bajada -= dif;
      referencia = a;
    }
  }
  return [subida, bajada];
}

/**
 * Tiempo en movimiento y pausas.
 *
 * - Un hueco entre dos puntos de al menos `pausaMinima` es una pausa (reloj parado).
 * - Cada intervalo cuenta como movimiento si la velocidad media en una ventana de
 *   ±ventanaVelocidad segundos alrededor supera el umbral.
 * - Un rato seguido sin movimiento de al menos `pausaMinima` también es una pausa.
 */
function calcularTiempos(
  tramos: PuntoGpx[][],
  t0: number,
  op: OpcionesProcesado,
): { movimiento: number; pausas: Pausa[] } {
  const pausas: Pausa[] = [];
  let movimiento = 0;

  // Huecos entre tramos: no cuentan como movimiento. Si son largos, son pausas.
  for (let k = 1; k < tramos.length; k++) {
    const fin = tramos[k - 1][tramos[k - 1].length - 1].t!;
    const inicio = tramos[k][0].t!;
    if ((inicio - fin) / 1000 >= op.pausaMinima) {
      pausas.push({ inicio: (fin - t0) / 1000, duracion: (inicio - fin) / 1000 });
    }
  }

  for (const tramo of tramos) {
    const n = tramo.length;
    const tiempos = tramo.map((p) => p.t! / 1000);
    // Distancia acumulada para calcular la de cualquier ventana de golpe.
    const acumulada = [0];
    for (let i = 1; i < n; i++) {
      acumulada.push(acumulada[i - 1] + distancia(tramo[i - 1].lat, tramo[i - 1].lon, tramo[i].lat, tramo[i].lon));
    }

    let quietoDesde: number | null = null; // segundos, inicio del rato parado
    let quietoDuracion = 0;
    const cerrarQuieto = () => {
      if (quietoDesde !== null && quietoDuracion >= op.pausaMinima) {
        pausas.push({ inicio: quietoDesde - t0 / 1000, duracion: quietoDuracion });
      }
      quietoDesde = null;
      quietoDuracion = 0;
    };

    let a = 0;
    let b = 0;
    for (let i = 0; i < n - 1; i++) {
      const dt = tiempos[i + 1] - tiempos[i];
      if (dt <= 0) continue;

      if (dt >= op.pausaMinima) {
        cerrarQuieto();
        pausas.push({ inicio: tiempos[i] - t0 / 1000, duracion: dt });
        continue;
      }

      // Ventana [a, b] de puntos alrededor del intervalo, sin cruzar huecos largos.
      const centro = (tiempos[i] + tiempos[i + 1]) / 2;
      while (a < i && (centro - tiempos[a] > op.ventanaVelocidad || hayHueco(tiempos, a, i, op.pausaMinima))) a++;
      if (b < i + 1) b = i + 1;
      while (
        b + 1 < n &&
        tiempos[b + 1] - centro <= op.ventanaVelocidad &&
        tiempos[b + 1] - tiempos[b] < op.pausaMinima
      )
        b++;
      while (b > i + 1 && tiempos[b] - centro > op.ventanaVelocidad) b--;

      const velocidad = (acumulada[b] - acumulada[a]) / (tiempos[b] - tiempos[a]);
      if (velocidad >= op.velocidadMovimiento) {
        movimiento += dt;
        cerrarQuieto();
      } else {
        if (quietoDesde === null) quietoDesde = tiempos[i];
        quietoDuracion += dt;
      }
    }
    cerrarQuieto();
  }

  pausas.sort((x, y) => x.inicio - y.inicio);
  return {
    movimiento,
    pausas: pausas.map((p) => ({ inicio: Math.round(p.inicio), duracion: Math.round(p.duracion) })),
  };
}

/** ¿Hay algún hueco largo entre los puntos desde y hasta? */
function hayHueco(tiempos: number[], desde: number, hasta: number, pausaMinima: number): boolean {
  for (let j = desde; j < hasta; j++) if (tiempos[j + 1] - tiempos[j] >= pausaMinima) return true;
  return false;
}

function redondear(n: number, decimales: number): number {
  const f = 10 ** decimales;
  return Math.round(n * f) / f;
}
