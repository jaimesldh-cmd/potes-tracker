import { traducir } from './cuenta';
import { supabase } from './supabase';

/** Herramientas del administrador del grupo (las reglas de la base de datos lo comprueban). */

export interface Miembro {
  id: string;
  nombre: string;
  admin: boolean;
  /** false: el código ha cambiado o le han quitado; sus fotos siguen. */
  dentro: boolean;
  fotos: number;
}

/** Espacio gratis de Supabase para archivos: 1 GB (= 1.024 MB). */
export const ESPACIO_GRATIS_BYTES = 1024 ** 3;

export async function listarMiembros(): Promise<Miembro[]> {
  const sb = await supabase();
  const [m, f] = await Promise.all([
    sb.from('miembros').select('id, nombre, admin, dentro').order('nombre'),
    sb.from('fotos').select('autor'),
  ]);
  if (m.error) throw new Error(traducir(m.error.message));
  if (f.error) throw new Error(traducir(f.error.message));
  const cuenta = new Map<string, number>();
  for (const { autor } of f.data ?? []) cuenta.set(autor as string, (cuenta.get(autor as string) ?? 0) + 1);
  return (m.data ?? []).map((x) => ({
    id: x.id as string,
    nombre: x.nombre as string,
    admin: x.admin as boolean,
    dentro: (x.dentro as boolean) || (x.admin as boolean),
    fotos: cuenta.get(x.id as string) ?? 0,
  }));
}

export async function quitarMiembro(id: string): Promise<void> {
  const sb = await supabase();
  const { data, error } = await sb.rpc('quitar_miembro', { quien: id });
  if (error) throw new Error(traducir(error.message));
  if (data !== true) throw new Error('No se ha podido quitar.');
}

export async function cambiarCodigo(nuevo: string): Promise<void> {
  if (nuevo.trim().length < 4) throw new Error('El código tiene que tener al menos 4 letras o números.');
  const sb = await supabase();
  const { data, error } = await sb.rpc('cambiar_codigo', { nuevo: nuevo.trim() });
  if (error) throw new Error(traducir(error.message));
  if (data !== true) throw new Error('No se ha podido cambiar el código.');
}

export async function espacio(): Promise<{ fotos: number; bytes: number }> {
  const sb = await supabase();
  const { data, error } = await sb.rpc('espacio_fotos');
  if (error) throw new Error(traducir(error.message));
  const fila = (data as { fotos: number; bytes: number }[] | null)?.[0];
  return { fotos: Number(fila?.fotos ?? 0), bytes: Number(fila?.bytes ?? 0) };
}

/** Borra todas las fotos de una persona (las de la base de datos y los archivos). */
export async function borrarFotosDe(autor: string): Promise<number> {
  const sb = await supabase();
  const { data, error } = await sb.from('fotos').select('id, archivo, miniatura').eq('autor', autor);
  if (error) throw new Error(traducir(error.message));
  if (!data?.length) return 0;
  const borrar = await sb.from('fotos').delete().eq('autor', autor);
  if (borrar.error) throw new Error(traducir(borrar.error.message));
  const archivos = data.flatMap((f) => [f.archivo as string, f.miniatura as string]);
  for (let i = 0; i < archivos.length; i += 100) await sb.storage.from('fotos').remove(archivos.slice(i, i + 100));
  return data.length;
}
