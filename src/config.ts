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

/**
 * Supabase (cuentas del grupo y fotos privadas, CLAUDE.md 6.7). La URL y la clave
 * pública van aquí a propósito: son públicas por diseño; lo que protege las fotos son
 * las reglas de `supabase/esquema.sql`. La clave secreta (service_role) NUNCA va aquí.
 * Vacías: la parte del grupo sale como «aún no está lista».
 */
export const SUPABASE_URL = 'https://pyumhgqwmqkeycpjhqls.supabase.co';
export const SUPABASE_CLAVE = 'sb_publishable_6jXu2Wk9pQHGXNj2rZEt5g_fnBKcJgF';
