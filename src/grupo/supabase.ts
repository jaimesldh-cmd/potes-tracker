import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLAVE, SUPABASE_URL } from '../config';

/** ¿Está configurado Supabase? (si no, la parte del grupo no sale). */
export const grupoConfigurado = (): boolean => !!SUPABASE_URL && !!SUPABASE_CLAVE;

let cliente: Promise<SupabaseClient> | null = null;

/** Cliente de Supabase. La librería se carga solo cuando hace falta. */
export function supabase(): Promise<SupabaseClient> {
  cliente ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_CLAVE, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'potes-tracker:sesion' },
    }),
  );
  return cliente;
}
