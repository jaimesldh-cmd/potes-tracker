import { puntoMasCercano } from '../seguimiento/progreso';
import type { Ruta } from '../store/tipos';
import type { PuntoPerfil } from '../ui/perfil-datos';
import type { DatosFoto } from './exif';

/** Dónde va una foto en la ruta. */
export interface Situacion {
  /** km de la ruta; null si la foto es de fuera de la ruta. */
  km: number | null;
  lat: number;
  lon: number;
  como: 'gps' | 'hora' | 'mano';
}

/** Más lejos que esto, la foto está «fuera de la ruta» y se pone en su sitio real. */
export const FUERA_DE_RUTA_M = 200;
/** Margen de hora antes del inicio y después del final del GPX. */
const MARGEN_HORA_S = 15 * 60;

/**
 * Sitúa una foto en la ruta: por su GPS o, si no lo tiene, por la hora frente a la del
 * GPX (solo vale si es de esa misma salida). null: hay que ponerla a mano.
 */
export function situarFoto(ruta: Ruta, puntos: PuntoPerfil[], datos: DatosFoto): Situacion | null {
  if (datos.lat !== null && datos.lon !== null) {
    const p = puntoMasCercano(puntos, datos.lat, datos.lon);
    if (p.distancia <= FUERA_DE_RUTA_M) return { km: p.km, lat: p.lat, lon: p.lon, como: 'gps' };
    return { km: null, lat: datos.lat, lon: datos.lon, como: 'gps' };
  }
  if (datos.fecha && ruta.fecha) {
    const s = (datos.fecha.getTime() - new Date(ruta.fecha).getTime()) / 1000;
    const p = enSegundo(ruta, puntos, s);
    if (p) return { ...p, como: 'hora' };
  }
  return null;
}

/** Punto de la ruta a esos segundos desde el inicio del GPX (o null si no cae dentro). */
function enSegundo(ruta: Ruta, puntos: PuntoPerfil[], s: number): { km: number; lat: number; lon: number } | null {
  // Los puntos del perfil van en el mismo orden que los de los tramos.
  const tiempos = ruta.tramos.flat().map((p) => p[3]);
  if (tiempos.length !== puntos.length) return null;
  const conHora = tiempos.map((t, i) => [t, i] as const).filter((x): x is [number, number] => x[0] !== null);
  if (conHora.length === 0) return null;
  const primero = conHora[0][0];
  const ultimo = conHora[conHora.length - 1][0];
  if (s < primero - MARGEN_HORA_S || s > ultimo + MARGEN_HORA_S) return null;
  if (s <= primero) return punto(puntos[conHora[0][1]]);
  if (s >= ultimo) return punto(puntos[conHora[conHora.length - 1][1]]);
  for (let k = 0; k + 1 < conHora.length; k++) {
    const [ta, ia] = conHora[k];
    const [tb, ib] = conHora[k + 1];
    if (s >= ta && s <= tb) {
      const a = puntos[ia];
      const b = puntos[ib];
      // En un salto de tramo (teleférico, pausa) se queda en el último punto andado.
      if (a.tramo !== b.tramo || tb === ta) return punto(a);
      const f = (s - ta) / (tb - ta);
      return { km: a.km + f * (b.km - a.km), lat: a.lat + f * (b.lat - a.lat), lon: a.lon + f * (b.lon - a.lon) };
    }
  }
  return null;
}

function punto(p: PuntoPerfil) {
  return { km: p.km, lat: p.lat, lon: p.lon };
}
