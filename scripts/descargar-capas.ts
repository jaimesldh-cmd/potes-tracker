/**
 * Descarga de OpenStreetMap (API de Overpass) las capas de montaña de Picos de
 * Europa y Liébana y las guarda en data/capas/capas.json.
 *
 * Uso: npm run capas                 todas las capas (necesita conexión)
 *      npm run capas -- pueblos agua   solo esas; las demás se conservan
 *
 * Datos © colaboradores de OpenStreetMap, licencia ODbL.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAJA_ZONA } from '../src/config';
import type { ArchivoCapas, IdCapa, Sitio } from '../src/capas/tipos';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const salida = join(raiz, 'data/capas/capas.json');
const SERVIDOR = 'https://overpass-api.de/api/interpreter';

const { sur, oeste, norte, este } = CAJA_ZONA;
const caja = `${sur},${oeste},${norte},${este}`;

/** Consulta de Overpass por capa. nwr = nodos, vías y relaciones. */
const CONSULTAS: Record<IdCapa, string> = {
  pueblos: `node["place"~"^(town|village|hamlet)$"]["name"](${caja});`,
  refugios: `nwr["tourism"~"^(alpine_hut|wilderness_hut)$"](${caja}); nwr["amenity"="shelter"](${caja});`,
  agua: `nwr["amenity"="drinking_water"](${caja}); nwr["natural"="spring"](${caja}); nwr["amenity"="fountain"]["drinking_water"](${caja}); nwr["amenity"="water_point"](${caja});`,
  aparcamientos: `nwr["amenity"="parking"](${caja});`,
  miradores: `nwr["tourism"="viewpoint"](${caja});`,
  remontes: `way["aerialway"](${caja}); node["aerialway"="station"](${caja});`,
  cumbres: `node["natural"="peak"]["name"](${caja});`,
};

/** Etiquetas que se guardan; el resto se descarta para que el archivo pese poco. */
const ETIQUETAS = [
  'name', 'ele', 'place', 'population', 'tourism', 'amenity', 'natural', 'aerialway', 'shelter_type',
  'drinking_water', 'fountain', 'seasonal', 'access', 'fee', 'capacity', 'beds',
  'phone', 'contact:phone', 'website', 'contact:website', 'opening_hours', 'operator',
];

interface ElementoOverpass {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  geometry?: { lat: number; lon: number }[];
  tags?: Record<string, string>;
}

async function consultar(id: IdCapa): Promise<Sitio[]> {
  const geometria = id === 'remontes' ? 'out geom;' : 'out center;';
  const consulta = `[out:json][timeout:90];(${CONSULTAS[id]});${geometria}`;
  for (let intento = 1; intento <= 3; intento++) {
    const r = await fetch(SERVIDOR, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'PotesTracker/1.0 (descarga de capas de montaña)',
      },
      body: new URLSearchParams({ data: consulta }),
    });
    if (r.ok) {
      const json = (await r.json()) as { elements: ElementoOverpass[] };
      return json.elements.map(aSitio).filter((s): s is Sitio => s !== null);
    }
    if (r.status !== 429 && r.status < 500) throw new Error(`Overpass respondió ${r.status} para «${id}»`);
    console.log(`  Overpass ocupado (${r.status}); reintento en ${intento * 20} s…`);
    await new Promise((ok) => setTimeout(ok, intento * 20_000));
  }
  throw new Error(`Overpass no responde para «${id}». Prueba más tarde.`);
}

function aSitio(e: ElementoOverpass): Sitio | null {
  const lat = e.lat ?? e.center?.lat ?? e.geometry?.[0]?.lat;
  const lon = e.lon ?? e.center?.lon ?? e.geometry?.[0]?.lon;
  if (lat === undefined || lon === undefined) return null;
  const t: Record<string, string> = {};
  for (const k of ETIQUETAS) if (e.tags?.[k]) t[k] = e.tags[k];
  const sitio: Sitio = { id: `${e.type[0]}${e.id}`, lat: redondear(lat), lon: redondear(lon), t };
  if (e.type === 'way' && e.geometry && e.tags?.aerialway && e.tags.aerialway !== 'station') {
    sitio.linea = e.geometry.map((g) => [redondear(g.lat), redondear(g.lon)]);
  }
  return sitio;
}

const redondear = (n: number) => Math.round(n * 1e5) / 1e5;

const todas = Object.keys(CONSULTAS) as IdCapa[];
const pedidas = process.argv.slice(2) as IdCapa[];
for (const p of pedidas) if (!todas.includes(p)) throw new Error(`Capa desconocida: ${p}. Son: ${todas.join(', ')}`);

// Las capas que no se piden se conservan del archivo anterior.
const anterior: Partial<ArchivoCapas> = existsSync(salida) ? JSON.parse(readFileSync(salida, 'utf8')) : {};
const capas = { ...(anterior.capas ?? {}) } as Record<IdCapa, Sitio[]>;
for (const id of pedidas.length > 0 ? pedidas : todas) {
  capas[id] = await consultar(id);
  console.log(`✓ ${id}: ${capas[id].length}`);
  await new Promise((ok) => setTimeout(ok, 2000)); // sin agobiar al servidor
}
const faltan = todas.filter((id) => !capas[id]);
if (faltan.length > 0) throw new Error(`Faltan capas: ${faltan.join(', ')}. Ejecuta npm run capas sin argumentos.`);

const archivo: ArchivoCapas = { version: 1, descargado: new Date().toISOString(), capas };
mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, JSON.stringify(archivo, null, 0) + '\n');
console.log(`\n→ data/capas/capas.json (${Math.round(JSON.stringify(archivo).length / 1024)} KB)`);
