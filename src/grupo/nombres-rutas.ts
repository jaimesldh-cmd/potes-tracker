import { traducir } from './cuenta';
import { grupoConfigurado, supabase } from './supabase';

/**
 * Nombres de las rutas cambiados por el administrador desde la app (CLAUDE.md 6.9).
 * Se guardan en el móvil para que valgan sin cobertura.
 */

const CLAVE = 'potes-tracker:nombres-rutas';

export type Nombres = Record<string, string>;

export function nombresGuardados(): Nombres {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Nombres;
  } catch {
    return {};
  }
}

function guardar(n: Nombres): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(n));
  } catch {
    // sin almacenamiento
  }
}

/** Los nombres de Supabase; null si no hay conexión (valen los guardados). */
export async function descargarNombres(): Promise<Nombres | null> {
  if (!grupoConfigurado()) return null;
  try {
    const sb = await supabase();
    const { data, error } = await sb.from('nombres_rutas').select('ruta, nombre');
    if (error) return null;
    const n: Nombres = Object.fromEntries((data ?? []).map((f) => [f.ruta as string, f.nombre as string]));
    guardar(n);
    return n;
  } catch {
    return null;
  }
}

export async function cambiarNombre(ruta: string, nombre: string): Promise<Nombres> {
  const sb = await supabase();
  const { error } = await sb.from('nombres_rutas').upsert({ ruta, nombre, cuando: new Date().toISOString() });
  if (error) throw new Error(traducir(error.message));
  const n = { ...nombresGuardados(), [ruta]: nombre };
  guardar(n);
  return n;
}
