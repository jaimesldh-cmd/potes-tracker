import type { RutaMetadatos } from './tipos';

const TIPOS = ['circular', 'ida-y-vuelta', 'lineal'];
const DIFICULTADES = ['fácil', 'media', 'difícil'];

/**
 * Comprueba data/rutas.json y devuelve la lista de errores (vacía si está bien).
 * Los mensajes son en español y dicen qué ruta y qué campo fallan.
 */
export function validarRutas(datos: unknown, gpxDisponibles: Set<string>): string[] {
  const errores: string[] = [];
  if (!Array.isArray(datos)) return ['rutas.json debe ser una lista: [ {…}, {…} ].'];

  const ids = new Set<string>();
  datos.forEach((r: Partial<RutaMetadatos>, i) => {
    const quien = `Ruta ${i + 1}${r && typeof r.id === 'string' ? ` («${r.id}»)` : ''}`;
    if (!r || typeof r !== 'object') {
      errores.push(`${quien}: no es un objeto.`);
      return;
    }
    if (typeof r.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.id)) {
      errores.push(`${quien}: «id» debe ir en minúsculas, sin tildes y con guiones (p. ej. "fuente-de-cosgaya").`);
    } else if (ids.has(r.id)) {
      errores.push(`${quien}: el id está repetido.`);
    } else {
      ids.add(r.id);
    }
    if (typeof r.nombre !== 'string' || r.nombre.trim() === '') errores.push(`${quien}: falta «nombre».`);
    if (typeof r.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(r.color)) {
      errores.push(`${quien}: «color» debe ser un color como "#d9480f".`);
    }
    if (!Array.isArray(r.gpx) || r.gpx.length === 0) {
      errores.push(`${quien}: «gpx» debe ser una lista con al menos un archivo.`);
    } else {
      for (const f of r.gpx) {
        if (!gpxDisponibles.has(f)) errores.push(`${quien}: no existe data/gpx/${f}.`);
      }
    }
    if (r.tipo !== undefined && !TIPOS.includes(r.tipo)) errores.push(`${quien}: «tipo» debe ser ${TIPOS.join(', ')}.`);
    if (r.dificultad !== undefined && !DIFICULTADES.includes(r.dificultad)) {
      errores.push(`${quien}: «dificultad» debe ser ${DIFICULTADES.join(', ')}.`);
    }
  });
  return errores;
}
