import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLAVE, SUPABASE_URL } from '../config';

/**
 * Para las pruebas automáticas: un Supabase de mentira (Playwright lo pone en
 * localStorage antes de abrir la app). En el uso normal no existe y manda config.ts.
 */
const CLAVE_PRUEBAS = 'potes-tracker:supabase-pruebas';

function destino(): { url: string; clave: string } {
  try {
    const o = JSON.parse(localStorage.getItem(CLAVE_PRUEBAS) ?? 'null') as { url?: string; clave?: string } | null;
    // Con la prueba puesta manda ella, aunque venga vacía («sin Supabase»).
    if (o) return { url: o.url ?? '', clave: o.clave ?? '' };
  } catch {
    // nada
  }
  return { url: SUPABASE_URL, clave: SUPABASE_CLAVE };
}

/** ¿Está configurado Supabase? (si no, la parte del grupo no sale). */
export const grupoConfigurado = (): boolean => {
  const d = destino();
  return !!d.url && !!d.clave;
};

let cliente: Promise<SupabaseClient> | null = null;

/** Cliente de Supabase. La librería se carga solo cuando hace falta. */
export function supabase(): Promise<SupabaseClient> {
  cliente ??= import('@supabase/supabase-js').then(({ createClient }) => {
    const { url, clave } = destino();
    return createClient(url, clave, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'potes-tracker:sesion' },
    });
  });
  return cliente;
}
