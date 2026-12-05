import type { SitioEnRuta } from '../capas/tipos';
import { desnivelConHisteresis } from '../gpx/procesar';
import type { PuntoPerfil } from '../ui/perfil-datos';
import { tiempoEstimado, type Ritmo } from './ritmo';

/**
 * Dónde estás respecto a la ruta: el punto más cercano del trazado, lo hecho y lo que
 * queda. Funciona sin conexión: solo usa el GPS y los datos de la ruta.
 */

/** A partir de esta distancia al trazado se avisa de que te has salido. */
export const FUERA_DE_RUTA = 100;
/** A partir de esta distancia no se calcula el progreso: aún no estás en la ruta. */
export const LEJOS_DE_RUTA = 1000;
/** Umbral para contar el desnivel que queda, igual que en el procesado de GPX. */
const HISTERESIS = 3;

export interface PuntoEnRuta {
  km: number;
  lat: number;
  lon: number;
  ele: number;
  /** Distancia desde tu posición al trazado, en m. */
  distancia: number;
}

export interface Progreso {
  enRuta: PuntoEnRuta;
  kmTotal: number;
  kmHechos: number;
  kmQuedan: number;
  subidaQueda: number;
  bajadaQueda: number;
  /** Segundos andando que quedan, con el ritmo del grupo. */
  tiempoQueda: number;
  /** Te has alejado del camino más de FUERA_DE_RUTA. */
  fuera: boolean;
  /** Estás tan lejos que aún no has empezado (o te has ido de la ruta). */
  lejos: boolean;
  /** Distancia en línea recta al inicio, en m. */
  alInicio: number;
  /** La próxima fuente o refugio por delante, con los km que faltan. */
  proximo: { sitio: SitioEnRuta; faltan: number } | null;
}

/** Metros por grado de latitud; los de longitud se corrigen con el coseno. */
const M_GRADO = 111_320;

/**
 * Punto del trazado más cercano a una posición, proyectando sobre cada segmento.
 * Si la ruta pasa dos veces cerca (ida y vuelta, lazos), y se sabe el km anterior,
 * se prefiere el candidato más cercano a ese km siempre que no esté más de 30 m peor.
 */
export function puntoMasCercano(puntos: PuntoPerfil[], lat: number, lon: number, kmAnterior: number | null = null): PuntoEnRuta {
  const cos = Math.cos((lat * Math.PI) / 180);
  const candidatos: PuntoEnRuta[] = [];
  const evaluar = (p: PuntoPerfil, q: PuntoPerfil | null) => {
    const px = (p.lon - lon) * cos * M_GRADO;
    const py = (p.lat - lat) * M_GRADO;
    let f = 0;
    if (q && q.tramo === p.tramo) {
      const dx = (q.lon - p.lon) * cos * M_GRADO;
      const dy = (q.lat - p.lat) * M_GRADO;
      const l2 = dx * dx + dy * dy;
      if (l2 > 0) f = Math.min(1, Math.max(0, -(px * dx + py * dy) / l2));
    } else if (q) {
      return;
    }
    const a = q ?? p;
    const x = px + f * (a.lon - p.lon) * cos * M_GRADO;
    const y = py + f * (a.lat - p.lat) * M_GRADO;
    candidatos.push({
      km: p.km + f * (a.km - p.km),
      lat: p.lat + f * (a.lat - p.lat),
      lon: p.lon + f * (a.lon - p.lon),
      ele: p.ele + f * (a.ele - p.ele),
      distancia: Math.hypot(x, y),
    });
  };
  if (puntos.length === 1) evaluar(puntos[0], null);
  for (let i = 0; i + 1 < puntos.length; i++) evaluar(puntos[i], puntos[i + 1]);

  let mejor = candidatos[0];
  for (const c of candidatos) if (c.distancia < mejor.distancia) mejor = c;
  if (kmAnterior === null) return mejor;
  let preferido = mejor;
  for (const c of candidatos) {
    if (c.distancia <= mejor.distancia + 30 && Math.abs(c.km - kmAnterior) < Math.abs(preferido.km - kmAnterior)) {
      preferido = c;
    }
  }
  return preferido;
}

export function calcularProgreso(
  puntos: PuntoPerfil[],
  enRuta: SitioEnRuta[],
  ritmo: Ritmo,
  lat: number,
  lon: number,
  kmAnterior: number | null = null,
  distanciaReal: number | null = null,
): Progreso {
  const punto = puntoMasCercano(puntos, lat, lon, kmAnterior);
  const kmTrazado = puntos[puntos.length - 1].km;
  const kmEnTrazado = Math.min(kmTrazado, Math.max(0, punto.km));
  // El trazado está simplificado y mide algo menos que la ruta: se escalan los km
  // para que hecho + queda sume lo mismo que dice la ficha.
  const escala = distanciaReal && kmTrazado > 0 ? distanciaReal / 1000 / kmTrazado : 1;
  const kmTotal = kmTrazado * escala;
  const kmHechos = kmEnTrazado * escala;
  const kmQuedan = Math.max(0, kmTotal - kmHechos);

  // Desnivel que queda: desde el punto actual hasta el final, tramo a tramo.
  let subidaQueda = 0;
  let bajadaQueda = 0;
  let altitudes = [punto.ele];
  let tramo: number | null = null;
  const cerrar = () => {
    const [s, b] = desnivelConHisteresis(altitudes, HISTERESIS);
    subidaQueda += s;
    bajadaQueda += b;
  };
  for (const p of puntos) {
    if (p.km <= kmEnTrazado) continue;
    if (tramo !== null && p.tramo !== tramo) {
      cerrar();
      altitudes = [];
    }
    tramo = p.tramo;
    altitudes.push(p.ele);
  }
  cerrar();

  const siguiente = enRuta.filter((s) => s.km >= kmEnTrazado - 0.05).sort((a, b) => a.km - b.km)[0];
  const primero = puntos[0];
  const cos = Math.cos((lat * Math.PI) / 180);
  const alInicio = Math.hypot((primero.lon - lon) * cos * M_GRADO, (primero.lat - lat) * M_GRADO);

  return {
    enRuta: punto,
    kmTotal,
    kmHechos,
    kmQuedan,
    subidaQueda,
    bajadaQueda,
    tiempoQueda: tiempoEstimado(ritmo, kmQuedan * 1000, subidaQueda, bajadaQueda),
    fuera: punto.distancia > FUERA_DE_RUTA,
    lejos: punto.distancia > LEJOS_DE_RUTA,
    alInicio,
    proximo: siguiente ? { sitio: siguiente, faltan: Math.max(0, siguiente.km - kmEnTrazado) * escala } : null,
  };
}
