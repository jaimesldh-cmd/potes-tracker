import { CAJA_ZONA } from '../config';
import { CACHE_DESCARGADO } from './comun';
import { teselasDeCaja, urlDePlantilla } from './teselas';

/**
 * «Descargar mapa de Picos»: guarda las teselas de la zona (zoom 10 a 15) para usar
 * el mapa sin cobertura. Solo mapas del IGN, que lo permiten (CC BY 4.0); nunca
 * OpenStreetMap ni OpenTopoMap, que lo prohíben o piden no hacerlo.
 * Pocas peticiones a la vez para no cargar el servidor; se puede cancelar.
 */

export const ZOOM_DESCARGA = { min: 10, max: 15 } as const;
const A_LA_VEZ = 4;
const CLAVE = 'potes-tracker:mapas-descargados';

export interface MapaDescargable {
  /** id de la capa base (capas-base.ts). */
  id: 'mtn' | 'pnoa';
  nombre: string;
  /** Tamaño medio medido de una tesela de la zona, para el cálculo previo. */
  kbPorTesela: number;
}

export const MAPAS_DESCARGABLES: MapaDescargable[] = [
  { id: 'mtn', nombre: 'Topográfico (MTN · IGN)', kbPorTesela: 21 },
  { id: 'pnoa', nombre: 'Satélite (PNOA · IGN)', kbPorTesela: 15 },
];

export interface InfoDescarga {
  fecha: string;
  teselas: number;
  bytes: number;
  fallidas: number;
}

export function teselasZona() {
  return teselasDeCaja(CAJA_ZONA, ZOOM_DESCARGA.min, ZOOM_DESCARGA.max);
}

export function descargados(): Partial<Record<MapaDescargable['id'], InfoDescarga>> {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as Partial<Record<MapaDescargable['id'], InfoDescarga>>;
  } catch {
    return {};
  }
}

function guardarInfo(id: MapaDescargable['id'], info: InfoDescarga | null): void {
  const todo = descargados();
  if (info) todo[id] = info;
  else delete todo[id];
  try {
    localStorage.setItem(CLAVE, JSON.stringify(todo));
  } catch {
    // sin almacenamiento
  }
}

export interface Progreso {
  hechas: number;
  total: number;
  bytes: number;
  fallidas: number;
}

export async function descargar(
  id: MapaDescargable['id'],
  plantilla: string,
  alProgreso: (p: Progreso) => void,
  senal: AbortSignal,
): Promise<InfoDescarga> {
  // Que el navegador no lo borre cuando le falte sitio (si lo permite).
  await navigator.storage?.persist?.().catch(() => false);
  const cache = await caches.open(CACHE_DESCARGADO);
  const urls = teselasZona().map((t) => urlDePlantilla(plantilla, t));
  const p: Progreso = { hechas: 0, total: urls.length, bytes: 0, fallidas: 0 };
  let siguiente = 0;

  const trabajador = async () => {
    while (siguiente < urls.length && !senal.aborted) {
      const url = urls[siguiente++];
      try {
        const ya = await cache.match(url);
        if (ya) {
          p.bytes += Number(ya.headers.get('content-length')) || 0;
        } else {
          const r = await bajar(url, senal);
          const datos = await r.blob();
          p.bytes += datos.size;
          await cache.put(url, new Response(datos, { headers: { 'content-type': r.headers.get('content-type') ?? 'image/jpeg', 'content-length': String(datos.size) } }));
        }
      } catch {
        if (senal.aborted) break;
        p.fallidas++;
      }
      p.hechas++;
      alProgreso({ ...p });
    }
  };
  await Promise.all(Array.from({ length: A_LA_VEZ }, trabajador));

  const info: InfoDescarga = { fecha: new Date().toISOString(), teselas: p.hechas - p.fallidas, bytes: p.bytes, fallidas: p.fallidas };
  if (!senal.aborted) guardarInfo(id, info);
  return info;
}

/** Con un reintento: en la montaña la conexión va y viene. */
async function bajar(url: string, senal: AbortSignal): Promise<Response> {
  for (let intento = 0; ; intento++) {
    try {
      const r = await fetch(url, { mode: 'cors', signal: senal });
      if (r.ok) return r;
      throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      if (intento >= 1 || senal.aborted) throw e;
      await new Promise((ok) => setTimeout(ok, 1000));
    }
  }
}

/** Borra las teselas de un mapa descargado. */
export async function borrar(id: MapaDescargable['id'], plantilla: string): Promise<void> {
  const cache = await caches.open(CACHE_DESCARGADO);
  await Promise.all(teselasZona().map((t) => cache.delete(urlDePlantilla(plantilla, t))));
  guardarInfo(id, null);
}

/** Lo que ocupa la app en el dispositivo, en bytes (aproximado). */
export async function ocupado(): Promise<number | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e?.usage ?? null;
  } catch {
    return null;
  }
}
