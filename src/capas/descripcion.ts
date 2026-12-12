import type { IdCapa, Sitio } from './tipos';
import { numero } from '../ui/formato';

/** Título y líneas del popup de un sitio, en español. */
export interface Descripcion {
  titulo: string;
  lineas: string[];
  enlaces: { texto: string; url: string }[];
}

const AVISO_AGUA = 'Dato de OpenStreetMap: la potabilidad no está garantizada.';

export function nombreGenerico(capa: IdCapa, s: Sitio): string {
  const t = s.t;
  switch (capa) {
    case 'refugios':
      if (t.tourism === 'alpine_hut') return 'Refugio';
      if (t.tourism === 'wilderness_hut') return 'Refugio libre';
      return 'Abrigo o cabaña';
    case 'agua':
      if (t.natural === 'spring') return 'Manantial';
      if (t.amenity === 'water_point') return 'Punto de agua';
      return 'Fuente';
    case 'aparcamientos':
      return 'Aparcamiento';
    case 'miradores':
      return 'Mirador';
    case 'remontes':
      return t.aerialway === 'station' ? 'Estación de teleférico' : 'Teleférico o remonte';
    case 'cumbres':
      return 'Cumbre';
    case 'pueblos':
      return 'Pueblo';
  }
}

export function describir(capa: IdCapa, s: Sitio): Descripcion {
  const t = s.t;
  const generico = nombreGenerico(capa, s);
  const titulo = t.name ?? generico;
  const lineas: string[] = [];
  if (t.name && capa !== 'pueblos') lineas.push(generico);
  if (t.ele && Number.isFinite(Number(t.ele))) lineas.push(`Altitud: ${numero(Number(t.ele))} m`);

  if (capa === 'refugios') {
    if (t.tourism === 'alpine_hut') lineas.push('Refugio de montaña, normalmente guardado.');
    else if (t.tourism === 'wilderness_hut') lineas.push('Sin guarda (libre).');
    if (t.capacity || t.beds) lineas.push(`Plazas: ${t.beds ?? t.capacity}`);
    if (t.opening_hours) lineas.push(`Horario: ${t.opening_hours}`);
  }

  if (t.a_mano) {
    // Añadido por alguien del grupo (CLAUDE.md 6.9).
    lineas.push(t.a_mano);
    return { titulo, lineas, enlaces: [] };
  }
  if (t.renombrado) lineas.push(t.renombrado);

  if (capa === 'agua') {
    if (t.drinking_water === 'yes') lineas.push('Potable según OpenStreetMap.');
    else if (t.drinking_water === 'no') lineas.push('No potable.');
    else if (t.amenity !== 'drinking_water') lineas.push('Potabilidad desconocida.');
    if (t.seasonal === 'yes') lineas.push('Puede secarse según la época.');
    lineas.push(AVISO_AGUA);
  }

  if (capa === 'aparcamientos') {
    if (t.fee === 'yes') lineas.push('De pago.');
    if (t.fee === 'no') lineas.push('Gratuito.');
    if (t.access === 'private') lineas.push('Privado.');
    if (t.capacity) lineas.push(`Plazas: ${t.capacity}`);
  }

  if (capa === 'remontes' && t.operator) lineas.push(t.operator);

  const enlaces: Descripcion['enlaces'] = [];
  const telefono = t.phone ?? t['contact:phone'];
  if (telefono) enlaces.push({ texto: `Llamar: ${telefono}`, url: `tel:${telefono.replace(/[^\d+]/g, '')}` });
  const web = t.website ?? t['contact:website'];
  if (web && /^https?:\/\//.test(web)) enlaces.push({ texto: 'Web', url: web });

  return { titulo, lineas, enlaces };
}
