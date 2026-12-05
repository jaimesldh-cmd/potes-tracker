import type { PuntoGpx } from './tipos';

/**
 * Lector de GPX 1.1 (trk/trkseg/trkpt con ele y time). Las extensiones de pulso y
 * cadencia se ignoran. Funciona igual en Node y en el navegador porque no depende
 * de DOMParser: el formato que genera Garmin es regular y basta con expresiones.
 */

export interface GpxLeido {
  nombre: string | null;
  fecha: string | null;
  /** Segmentos tal como vienen en el archivo (trkseg). */
  segmentos: PuntoGpx[][];
}

export class ErrorGpx extends Error {}

const RE_TRKSEG = /<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/g;
const RE_TRKPT = /<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g;

function atributo(atributos: string, nombre: string): number | null {
  const m = new RegExp(`\\b${nombre}\\s*=\\s*["']([^"']+)["']`).exec(atributos);
  return m ? Number(m[1]) : null;
}

function etiqueta(xml: string, nombre: string): string | null {
  const m = new RegExp(`<${nombre}\\b[^>]*>([\\s\\S]*?)</${nombre}>`).exec(xml);
  return m ? decodificar(m[1].trim()) : null;
}

function decodificar(texto: string): string {
  return texto
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

export function leerGpx(xml: string): GpxLeido {
  if (!/<gpx\b/.test(xml)) throw new ErrorGpx('El archivo no es un GPX.');

  const trk = /<trk\b[^>]*>([\s\S]*?)<\/trk>/.exec(xml)?.[1] ?? '';
  const nombre = etiqueta(trk.split('<trkseg')[0], 'name');
  const metadatos = /<metadata\b[^>]*>([\s\S]*?)<\/metadata>/.exec(xml)?.[1] ?? '';

  const segmentos: PuntoGpx[][] = [];
  for (const seg of xml.matchAll(RE_TRKSEG)) {
    const puntos: PuntoGpx[] = [];
    for (const m of seg[1].matchAll(RE_TRKPT)) {
      const lat = atributo(m[1], 'lat');
      const lon = atributo(m[1], 'lon');
      if (lat === null || lon === null || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const cuerpo = m[2] ?? '';
      const ele = etiqueta(cuerpo, 'ele');
      const time = etiqueta(cuerpo, 'time');
      const t = time ? Date.parse(time) : NaN;
      puntos.push({
        lat,
        lon,
        ele: ele !== null && Number.isFinite(Number(ele)) ? Number(ele) : null,
        t: Number.isFinite(t) ? t : null,
      });
    }
    if (puntos.length > 0) segmentos.push(puntos);
  }

  if (segmentos.length === 0) throw new ErrorGpx('El GPX no tiene ningún punto de track.');

  const primeraHora = segmentos.flat().find((p) => p.t !== null)?.t ?? null;
  const fecha = etiqueta(metadatos, 'time') ?? (primeraHora !== null ? new Date(primeraHora).toISOString() : null);

  return { nombre, fecha, segmentos };
}
