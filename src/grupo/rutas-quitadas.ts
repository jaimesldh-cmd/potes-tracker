import { traducir } from './cuenta';
import { grupoConfigurado, supabase } from './supabase';

/**
 * Rutas que el administrador ha quitado desde la app (no se borra el GPX: se ocultan
 * para todos y se pueden recuperar). Se guardan en el móvil para que valga sin cobertura.
 */

const CLAVE = 'potes-tracker:rutas-quitadas';

export function quitadasGuardadas(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(CLAVE) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function guardar(ids: Set<string>): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify([...ids]));
  } catch {
    // sin almacenamiento
  }
}

/** La lista de Supabase; null si no hay Supabase o no hay conexión (vale la guardada). */
export async function descargarQuitadas(): Promise<Set<string> | null> {
  if (!grupoConfigurado()) return null;
  try {
    const sb = await supabase();
    const { data, error } = await sb.from('rutas_quitadas').select('ruta');
    if (error) return null;
    const ids = new Set((data ?? []).map((f) => f.ruta as string));
    guardar(ids);
    return ids;
  } catch {
    return null;
  }
}

export async function quitarRuta(id: string): Promise<Set<string>> {
  const sb = await supabase();
  const { error } = await sb.from('rutas_quitadas').insert({ ruta: id });
  // 23505: ya estaba quitada (desde otro móvil).
  if (error && error.code !== '23505') throw new Error(traducir(error.message));
  const ids = quitadasGuardadas();
  ids.add(id);
  guardar(ids);
  return ids;
}

export async function recuperarRuta(id: string): Promise<Set<string>> {
  const sb = await supabase();
  const { error } = await sb.from('rutas_quitadas').delete().eq('ruta', id);
  if (error) throw new Error(traducir(error.message));
  const ids = quitadasGuardadas();
  ids.delete(id);
  guardar(ids);
  return ids;
}
