/** Datos fijos de la app. */

export const NOMBRE_APP = 'Potes Tracker';

/** Base del viaje. */
export const HOTEL = {
  nombre: 'Hotel del Oso',
  lugar: 'Cosgaya',
  lat: 43.11517,
  lon: -4.72899,
} as const;

/** Caja aproximada de Picos de Europa y Liébana (sección 6.2 del CLAUDE.md). */
export const CAJA_ZONA = {
  sur: 43.05,
  norte: 43.35,
  oeste: -5.15,
  este: -4.55,
} as const;

export const ZOOM_INICIAL = 12;
export const ZOOM_MAXIMO = 19;
