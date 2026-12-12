import type { LugarCercano } from '../capas/cercanos';
import { distancia } from '../gpx/geo';
import type { Ruta } from '../store/tipos';

/** Enlaces para abrir un destino en las apps de navegación (petición de Manuel). */
export function enlacesNavegacion(lat: number, lon: number, etiqueta: string): { nombre: string; url: string }[] {
  const destino = `${lat},${lon}`;
  const texto = encodeURIComponent(etiqueta);
  return [
    { nombre: 'Google Maps', url: `https://www.google.com/maps/dir/?api=1&destination=${destino}` },
    { nombre: 'Waze', url: `https://waze.com/ul?ll=${destino}&navigate=yes` },
    { nombre: 'Apple Maps', url: `https://maps.apple.com/?daddr=${destino}&q=${texto}` },
    { nombre: 'Otra app (Android)', url: `geo:${destino}?q=${destino}(${texto})` },
  ];
}

export interface Destino {
  lat: number;
  lon: number;
  /** Qué es: «Aparcamiento de …», «Inicio de la ruta»… */
  descripcion: string;
}

/** «Ir al inicio» lleva al aparcamiento si está definido; si no, al primer punto del GPX. */
export function destinoInicio(ruta: Ruta): Destino {
  const a = ruta.logistica?.aparcamiento;
  if (a?.lat !== undefined && a.lon !== undefined) {
    return { lat: a.lat, lon: a.lon, descripcion: a.nombre ? `Aparcamiento: ${a.nombre}` : 'Aparcamiento' };
  }
  return { lat: ruta.inicio[0], lon: ruta.inicio[1], descripcion: 'Primer punto de la ruta' };
}

/** «Ir al final» lleva al final de la logística si tiene coordenadas; si no, al último punto. */
export function destinoFinal(ruta: Ruta): Destino {
  const f = ruta.logistica?.final;
  if (f?.lat !== undefined && f.lon !== undefined) {
    return { lat: f.lat, lon: f.lon, descripcion: f.nombre ?? 'Final' };
  }
  return { lat: ruta.final[0], lon: ruta.final[1], descripcion: 'Último punto de la ruta' };
}

/** «Fuente Dé», o «cerca de Congarna» si el pueblo queda a más de 500 m; a más de 2 km, nada
 * (en plena montaña, «cerca de Sotres» a 4 km confunde más que ayuda). */
export function textoLugar(lugar: LugarCercano | null): string | null {
  if (!lugar || lugar.distancia > 2000) return null;
  return lugar.distancia <= 500 ? lugar.nombre : `cerca de ${lugar.nombre}`;
}

/** «Sale de Fuente Dé · llega al Hotel del Oso». */
export function textoSalidaLlegada(ruta: Ruta): string | null {
  const ini = textoLugar(ruta.lugares?.inicio ?? null);
  const fin = textoLugar(ruta.lugares?.final ?? null);
  if (!ini && !fin) return null;
  const conArticulo = (t: string) => (t.startsWith('Hotel') ? `al ${t}` : `a ${t}`);
  const partes: string[] = [];
  if (ini) partes.push(ini.startsWith('cerca de') ? `Sale ${ini}` : `Sale de ${ini}`);
  if (fin) {
    const mismoSitio = ini && fin === ini && distancia(ruta.inicio[0], ruta.inicio[1], ruta.final[0], ruta.final[1]) < 500;
    const llega = fin.startsWith('cerca de') ? `llega ${fin}` : `llega ${conArticulo(fin)}`;
    partes.push(mismoSitio ? 'vuelve al mismo sitio' : llega);
  }
  return partes.join(' · ');
}
