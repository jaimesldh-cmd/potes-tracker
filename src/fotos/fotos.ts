import { supabase } from '../grupo/supabase';
import { traducir } from '../grupo/cuenta';
import type { Situacion } from './situar';

/** Una foto del grupo, situada en una ruta. */
export interface Foto {
  id: string;
  autor: string;
  autorNombre: string;
  ruta: string;
  km: number | null;
  lat: number | null;
  lon: number | null;
  fecha: string | null;
  como: 'gps' | 'hora' | 'mano';
  archivo: string;
  miniatura: string;
  ancho: number | null;
  alto: number | null;
  nota: string | null;
  creada: string;
}

/** Tamaños de las copias: la grande para verla, la pequeña para las tiras. */
const LADO_GRANDE = 1600;
const LADO_MINI = 400;
/** Las direcciones firmadas para ver las fotos duran un día. */
const DURACION_URL_S = 24 * 3600;

/**
 * Fotos del grupo en Supabase: privadas, solo las ve quien ha puesto el código.
 * Cada uno sube las que elige; se guardan achicadas y sin EXIF (el canvas lo quita).
 */
export class Fotos {
  private urls = new Map<string, { url: string; caduca: number }>();

  async listar(ruta: string): Promise<Foto[]> {
    const sb = await supabase();
    const { data, error } = await sb
      .from('fotos')
      .select('*, miembros(nombre)')
      .eq('ruta', ruta)
      .order('km', { ascending: true, nullsFirst: false });
    if (error) throw new Error(traducir(error.message));
    return (data ?? []).map((f) => {
      const { miembros, ...resto } = f as Foto & { miembros: { nombre: string } | null };
      return { ...resto, autorNombre: miembros?.nombre ?? '' };
    });
  }

  /** Direcciones para ver las fotos (el almacén es privado). */
  async direcciones(rutas: string[]): Promise<Map<string, string>> {
    const ahora = Date.now();
    const faltan = rutas.filter((r) => (this.urls.get(r)?.caduca ?? 0) < ahora + 60_000);
    if (faltan.length) {
      const sb = await supabase();
      const { data, error } = await sb.storage.from('fotos').createSignedUrls(faltan, DURACION_URL_S);
      if (error) throw new Error(traducir(error.message));
      for (const d of data ?? []) {
        if (d.signedUrl && d.path) this.urls.set(d.path, { url: d.signedUrl, caduca: ahora + DURACION_URL_S * 1000 });
      }
    }
    return new Map(rutas.filter((r) => this.urls.has(r)).map((r) => [r, this.urls.get(r)!.url]));
  }

  async subir(archivo: File, ruta: string, autor: string, situacion: Situacion, fecha: Date | null): Promise<void> {
    const grande = await achicar(archivo, LADO_GRANDE, 0.85);
    const mini = await achicar(archivo, LADO_MINI, 0.78);
    const sb = await supabase();
    const nombre = `${autor}/${crypto.randomUUID()}`;
    const subirUno = async (camino: string, blob: Blob) => {
      const { error } = await sb.storage.from('fotos').upload(camino, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw new Error(traducir(error.message));
    };
    await subirUno(`${nombre}.jpg`, grande.blob);
    await subirUno(`${nombre}-mini.jpg`, mini.blob);
    const { error } = await sb.from('fotos').insert({
      ruta,
      km: situacion.km,
      lat: situacion.lat,
      lon: situacion.lon,
      fecha: fecha?.toISOString() ?? null,
      como: situacion.como,
      archivo: `${nombre}.jpg`,
      miniatura: `${nombre}-mini.jpg`,
      ancho: grande.ancho,
      alto: grande.alto,
    });
    if (error) {
      await sb.storage.from('fotos').remove([`${nombre}.jpg`, `${nombre}-mini.jpg`]);
      throw new Error(traducir(error.message));
    }
  }

  async borrar(foto: Foto): Promise<void> {
    const sb = await supabase();
    const { error } = await sb.from('fotos').delete().eq('id', foto.id);
    if (error) throw new Error(traducir(error.message));
    await sb.storage.from('fotos').remove([foto.archivo, foto.miniatura]);
  }
}

/** Copia JPEG con el lado mayor como mucho `lado` px (girada según el EXIF, sin EXIF). */
export async function achicar(archivo: Blob, lado: number, calidad: number): Promise<{ blob: Blob; ancho: number; alto: number }> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  const escala = Math.min(1, lado / Math.max(imagen.width, imagen.height));
  const ancho = Math.round(imagen.width * escala);
  const alto = Math.round(imagen.height * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  imagen.close();
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', calidad));
  if (!blob) throw new Error('No se ha podido preparar la foto.');
  return { blob, ancho, alto };
}
