/** Capas de montaña sacadas de OpenStreetMap (sección 6.2 del CLAUDE.md). */

export type IdCapa = 'pueblos' | 'refugios' | 'agua' | 'aparcamientos' | 'miradores' | 'remontes' | 'cumbres';

export const CAPAS: { id: IdCapa; nombre: string; porDefecto: boolean }[] = [
  { id: 'pueblos', nombre: 'Pueblos', porDefecto: true },
  { id: 'refugios', nombre: 'Refugios y cabañas', porDefecto: true },
  { id: 'agua', nombre: 'Fuentes y agua', porDefecto: true },
  { id: 'aparcamientos', nombre: 'Aparcamientos', porDefecto: false },
  { id: 'miradores', nombre: 'Miradores', porDefecto: false },
  { id: 'remontes', nombre: 'Teleféricos y remontes', porDefecto: true },
  { id: 'cumbres', nombre: 'Cumbres', porDefecto: false },
];

/** Un sitio de una capa. Solo se guardan las etiquetas de OSM que usa la app. */
export interface Sitio {
  /** Identificador de OSM: n123 (nodo) o w123 (vía). */
  id: string;
  lat: number;
  lon: number;
  /** Etiquetas útiles: name, ele, tourism, amenity, natural, drinking_water, phone, website… */
  t: Record<string, string>;
  /** Solo en remontes: el trazado del cable. */
  linea?: [number, number][];
}

export interface ArchivoCapas {
  version: 1;
  /** Fecha de la descarga de OSM. */
  descargado: string;
  capas: Record<IdCapa, Sitio[]>;
}

/** Sitio de agua o refugio cerca de una ruta, con el km en que aparece. */
export interface SitioEnRuta {
  capa: 'refugios' | 'agua';
  id: string;
  km: number;
  /** Distancia al trazado, en m. */
  distancia: number;
}
