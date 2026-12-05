/** Cálculo de teselas (malla web Mercator, la de Leaflet y la WMTS GoogleMapsCompatible). */

export interface Caja {
  sur: number;
  norte: number;
  oeste: number;
  este: number;
}

export interface Tesela {
  x: number;
  y: number;
  z: number;
}

export function teselaDe(lat: number, lon: number, z: number): { x: number; y: number } {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return {
    x: Math.floor(((lon + 180) / 360) * n),
    y: Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n),
  };
}

/** Todas las teselas que cubren la caja entre dos zooms. */
export function teselasDeCaja(caja: Caja, zMin: number, zMax: number): Tesela[] {
  const salida: Tesela[] = [];
  for (let z = zMin; z <= zMax; z++) {
    const a = teselaDe(caja.norte, caja.oeste, z);
    const b = teselaDe(caja.sur, caja.este, z);
    for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) salida.push({ x, y, z });
  }
  return salida;
}

/** URL de una tesela a partir de la plantilla de Leaflet ({z}, {x}, {y}, {s}). */
export function urlDePlantilla(plantilla: string, t: Tesela, subdominio = 'a'): string {
  return plantilla.replace(/\{(\w+)\}/g, (todo, clave: string) =>
    clave === 'x' ? String(t.x) : clave === 'y' ? String(t.y) : clave === 'z' ? String(t.z) : clave === 's' ? subdominio : todo,
  );
}
