import type { Estadisticas, Punto } from '../gpx/tipos';

/** Un lugar con nombre y, si se conoce, coordenadas. */
export interface Lugar {
  nombre?: string;
  lat?: number;
  lon?: number;
}

export interface Logistica {
  aparcamiento?: Lugar;
  final?: Lugar;
  /** Cómo se sube, p. ej. «Teleférico de Fuente Dé». */
  subida?: string;
  /** Cómo se vuelve, p. ej. «Se acaba en el hotel». */
  vuelta?: string;
}

export type TipoRuta = 'circular' | 'ida-y-vuelta' | 'lineal';
export type Dificultad = 'fácil' | 'media' | 'difícil';

/** Entrada de data/rutas.json (se edita a mano). */
export interface RutaMetadatos {
  id: string;
  nombre: string;
  /** GPX en data/gpx/. Puede haber varias versiones; por ahora se usa la primera. */
  gpx: string[];
  color: string;
  tipo?: TipoRuta;
  dificultad?: Dificultad;
  epoca?: string;
  logistica?: Logistica;
  notas?: string;
}

/** Ruta lista para la app (public/data/rutas.procesadas.json). */
export interface Ruta extends RutaMetadatos {
  fecha: string | null;
  tramos: Punto[][];
  estadisticas: Estadisticas;
  inicio: [lat: number, lon: number];
  final: [lat: number, lon: number];
}

export interface ArchivoRutas {
  version: 1;
  generado: string;
  rutas: Ruta[];
}
