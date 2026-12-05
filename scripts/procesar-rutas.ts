/**
 * Prepara las rutas para la app:
 *   data/rutas.json + data/gpx/*.gpx  →  public/data/rutas.procesadas.json
 *
 * Uso: npm run rutas   (también se ejecuta solo antes de npm run dev y npm run build)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lugarMasCercano, sitiosEnRuta } from '../src/capas/cercanos';
import type { ArchivoCapas } from '../src/capas/tipos';
import { HOTEL } from '../src/config';
import { procesarGpx } from '../src/gpx/procesar';
import type { ArchivoRutas, Ruta, RutaMetadatos } from '../src/store/tipos';
import { validarRutas } from '../src/store/validar';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const carpetaGpx = join(raiz, 'data/gpx');
const archivoRutas = join(raiz, 'data/rutas.json');
const salida = join(raiz, 'public/data/rutas.procesadas.json');
const archivoCapas = join(raiz, 'data/capas/capas.json');
const salidaCapas = join(raiz, 'public/data/capas.json');

/** Distancia máxima al trazado para «En esta ruta», en m. */
const CERCA_DE_LA_RUTA = 150;

function fallar(mensajes: string[]): never {
  console.error('\n✗ No se han podido preparar las rutas:\n');
  for (const m of mensajes) console.error(`  - ${m}`);
  console.error('');
  process.exit(1);
}

let metadatos: unknown;
try {
  metadatos = JSON.parse(readFileSync(archivoRutas, 'utf8'));
} catch (e) {
  fallar([`data/rutas.json no se puede leer: ${(e as Error).message}`]);
}

const gpxDisponibles = new Set(existsSync(carpetaGpx) ? readdirSync(carpetaGpx).filter((f) => f.endsWith('.gpx')) : []);
const errores = validarRutas(metadatos, gpxDisponibles);
if (errores.length > 0) fallar(errores);

// Capas de montaña (de npm run capas). Sin ellas, las rutas se preparan igual.
let capas: ArchivoCapas | null = null;
if (existsSync(archivoCapas)) {
  capas = JSON.parse(readFileSync(archivoCapas, 'utf8')) as ArchivoCapas;
} else {
  console.warn('⚠ Falta data/capas/capas.json: ejecuta npm run capas. Sigo sin pueblos ni capas de montaña.');
}
const junto = capas
  ? [
      ...capas.capas.agua.map((sitio) => ({ capa: 'agua' as const, sitio })),
      ...capas.capas.refugios.map((sitio) => ({ capa: 'refugios' as const, sitio })),
    ]
  : [];
const pueblos = capas?.capas.pueblos ?? [];
const hotel = [{ nombre: HOTEL.nombre, lat: HOTEL.lat, lon: HOTEL.lon }];

const rutas: Ruta[] = [];
for (const meta of metadatos as RutaMetadatos[]) {
  const archivo = meta.gpx[0];
  let trazado;
  try {
    trazado = procesarGpx(readFileSync(join(carpetaGpx, archivo), 'utf8'));
  } catch (e) {
    fallar([`«${meta.id}» (${archivo}): ${(e as Error).message}`]);
  }
  const puntos = trazado.tramos.flat();
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];
  rutas.push({
    ...meta,
    fecha: trazado.fecha,
    tramos: trazado.tramos,
    estadisticas: trazado.estadisticas,
    inicio: [primero[0], primero[1]],
    final: [ultimo[0], ultimo[1]],
    lugares: {
      inicio: lugarMasCercano(primero[0], primero[1], pueblos, hotel),
      final: lugarMasCercano(ultimo[0], ultimo[1], pueblos, hotel),
    },
    enRuta: sitiosEnRuta(trazado.tramos, junto, CERCA_DE_LA_RUTA),
  });
  const r = rutas[rutas.length - 1];

  const e = trazado.estadisticas;
  const h = (s: number | null) => (s === null ? '—' : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
  console.log(
    `✓ ${meta.nombre}: ${(e.distancia / 1000).toFixed(1)} km, +${e.desnivelPositivo}/−${e.desnivelNegativo} m, ` +
      `${h(e.tiempoTotal)} (${h(e.tiempoMovimiento)} en movimiento), ${puntos.length} puntos` +
      (meta.gpx.length > 1 ? ` [se usa ${archivo}; las otras versiones se guardan para más adelante]` : ''),
  );
  if (capas) {
    const agua = r.enRuta.filter((x) => x.capa === 'agua').length;
    const refugios = r.enRuta.length - agua;
    console.log(
      `  de ${r.lugares.inicio?.nombre ?? '?'} a ${r.lugares.final?.nombre ?? '?'} · ${agua} fuentes y ${refugios} refugios cerca`,
    );
  }
}

const resultado: ArchivoRutas = { version: 1, generado: new Date().toISOString(), rutas };
mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, JSON.stringify(resultado));
if (capas) writeFileSync(salidaCapas, JSON.stringify(capas));
console.log(`\n${rutas.length} rutas → public/data/rutas.procesadas.json (${Math.round(JSON.stringify(resultado).length / 1024)} KB)`);
