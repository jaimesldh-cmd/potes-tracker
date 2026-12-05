import type { ArchivoCapas } from './tipos';

/** Capas de montaña preparadas (public/data/capas.json, generado por npm run rutas). */
export async function cargarCapas(url = `${import.meta.env.BASE_URL}data/capas.json`): Promise<ArchivoCapas> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`No se han podido cargar las capas de montaña (${r.status}).`);
  return r.json();
}
