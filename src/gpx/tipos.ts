/** Tipos del procesado de GPX, compartidos por el script de preparación y la app. */

/** Punto leído del GPX: latitud, longitud, altitud (m) y hora (ms desde 1970). */
export interface PuntoGpx {
  lat: number;
  lon: number;
  ele: number | null;
  t: number | null;
}

/**
 * Punto procesado y compacto: [lat, lon, altitud en m, segundos desde el inicio].
 * La altitud es la suavizada. Si el GPX no trae hora, t es null.
 */
export type Punto = [lat: number, lon: number, ele: number, t: number | null];

/** Una pausa larga: el reloj dejó de grabar o no hubo movimiento. */
export interface Pausa {
  /** Segundos desde el inicio de la ruta. */
  inicio: number;
  /** Duración en segundos. */
  duracion: number;
}

export interface Estadisticas {
  /** Distancia en metros (sin contar los saltos entre tramos). */
  distancia: number;
  desnivelPositivo: number;
  desnivelNegativo: number;
  altitudMinima: number;
  altitudMaxima: number;
  /** Segundos entre el primer y el último punto. null si no hay horas. */
  tiempoTotal: number | null;
  /** Segundos en movimiento. null si no hay horas. */
  tiempoMovimiento: number | null;
  pausas: Pausa[];
}

/** Resultado del procesado de un GPX. */
export interface TrazadoProcesado {
  /** Fecha y hora de inicio en ISO 8601, si el GPX la trae. */
  fecha: string | null;
  /** Nombre que trae el GPX (Garmin pone «Camaleño Senderismo» a todas). Solo informativo. */
  nombreGpx: string | null;
  /** Tramos de la ruta: se parte donde hay saltos sin puntos (teleférico, coche…). */
  tramos: Punto[][];
  estadisticas: Estadisticas;
}
