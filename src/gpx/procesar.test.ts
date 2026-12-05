import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { procesarGpx } from './procesar';
import { leerGpx, ErrorGpx } from './parser';
import { simplificar } from './simplificar';
import { distancia } from './geo';
import type { Punto } from './tipos';

const leer = (archivo: string) => readFileSync(new URL(`../../data/gpx/${archivo}`, import.meta.url), 'utf8');
const min = (s: number | null) => (s ?? NaN) / 60;

describe('valores de referencia (sección 5 del CLAUDE.md)', () => {
  it('activity_12665842590.gpx: Fuente Dé → Cosgaya, 9 nov 2023', () => {
    const r = procesarGpx(leer('activity_12665842590.gpx'));
    const e = r.estadisticas;

    expect(r.fecha).toBe('2023-11-09T11:11:20.000Z');
    expect(e.distancia / 1000).toBeCloseTo(16.8, 1); // ~16,8 km
    expect(e.desnivelPositivo).toBeGreaterThanOrEqual(590); // ~+620 m
    expect(e.desnivelPositivo).toBeLessThanOrEqual(650);
    expect(e.desnivelNegativo).toBeGreaterThanOrEqual(990); // ~−1.020 m
    expect(e.desnivelNegativo).toBeLessThanOrEqual(1050);
    expect(min(e.tiempoTotal)).toBeCloseTo(6 * 60 + 43, 0); // 6 h 43 min
    expect(min(e.tiempoMovimiento)).toBeGreaterThanOrEqual(4 * 60 + 5); // ~4 h 20 min
    expect(min(e.tiempoMovimiento)).toBeLessThanOrEqual(4 * 60 + 35);

    // 4 pausas: 31, 65, 13 y 9 min.
    expect(e.pausas.map((p) => Math.round(p.duracion / 60))).toEqual([31, 65, 13, 9]);

    expect(e.altitudMinima).toBeGreaterThan(650);
    expect(e.altitudMaxima).toBeLessThan(1450);
  });

  it('activity_17450396465.gpx: … → Potes, 3 nov 2024', () => {
    const e = procesarGpx(leer('activity_17450396465.gpx')).estadisticas;

    expect(e.distancia / 1000).toBeCloseTo(2.9, 1); // ~2,9 km
    expect(e.desnivelPositivo).toBeLessThanOrEqual(10); // ~0 m
    expect(e.desnivelNegativo).toBeGreaterThanOrEqual(205); // ~−220 m
    expect(e.desnivelNegativo).toBeLessThanOrEqual(235);
    expect(min(e.tiempoTotal)).toBeCloseTo(44, 0); // 44 min
    expect(min(e.tiempoMovimiento)).toBeGreaterThanOrEqual(38); // ~41 min
    expect(min(e.tiempoMovimiento)).toBeLessThanOrEqual(44);
    expect(e.pausas).toEqual([]);
  });

  it('sin limpiar, el desnivel sale ~125 m más alto en cada sentido', () => {
    const xml = leer('activity_12665842590.gpx');
    const limpio = procesarGpx(xml).estadisticas;
    const puntos = leerGpx(xml).segmentos.flat();
    let sube = 0;
    let baja = 0;
    for (let i = 1; i < puntos.length; i++) {
      const d = puntos[i].ele! - puntos[i - 1].ele!;
      if (d > 0) sube += d;
      else baja -= d;
    }
    expect(sube - limpio.desnivelPositivo).toBeGreaterThan(100);
    expect(baja - limpio.desnivelNegativo).toBeGreaterThan(100);
  });

  it('simplifica mucho sin perder la forma ni los extremos', () => {
    const xml = leer('activity_12665842590.gpx');
    const r = procesarGpx(xml);
    const original = leerGpx(xml).segmentos.flat();
    const puntos = r.tramos.flat();
    expect(puntos.length).toBeLessThan(original.length / 4);
    expect(r.tramos).toHaveLength(1);
    // Inicio y final se conservan.
    expect(distancia(puntos[0][0], puntos[0][1], original[0].lat, original[0].lon)).toBeLessThan(2);
    const u = original[original.length - 1];
    const f = puntos[puntos.length - 1];
    expect(distancia(f[0], f[1], u.lat, u.lon)).toBeLessThan(2);
    // Las horas son segundos desde el inicio y van en orden.
    const ts = puntos.map((p) => p[3]!);
    expect(ts[0]).toBe(0);
    expect(ts.every((t, i) => i === 0 || t >= ts[i - 1])).toBe(true);
  });
});

/** GPX sintético a partir de [lat, lon, ele, segundos]. */
function gpx(puntos: [number, number, number, number][]): string {
  const base = Date.parse('2025-08-03T08:00:00Z');
  const trkpts = puntos
    .map(
      ([lat, lon, ele, s]) =>
        `<trkpt lat="${lat}" lon="${lon}"><ele>${ele}</ele><time>${new Date(base + s * 1000).toISOString()}</time></trkpt>`,
    )
    .join('');
  return `<?xml version="1.0"?><gpx version="1.1"><trk><name>Prueba</name><trkseg>${trkpts}</trkseg></trk></gpx>`;
}

/** Camino recto hacia el norte a `v` m/s, un punto cada `cada` segundos. */
function recto(n: number, v: number, cada = 5, desdeS = 0, desdeLat = 43.1): [number, number, number, number][] {
  const grados = (v * cada) / 111_195;
  return Array.from({ length: n }, (_, i) => [desdeLat + i * grados, -4.7, 1000, desdeS + i * cada]);
}

describe('limpieza', () => {
  it('quita un punto imposible (salto a más de 8 m/s)', () => {
    const pts = recto(50, 1.2);
    pts[20] = [pts[20][0] + 0.01, pts[20][1], 1000, pts[20][3]]; // ~1,1 km en 5 s
    const conError = procesarGpx(gpx(pts)).estadisticas.distancia;
    const sinError = procesarGpx(gpx(recto(50, 1.2))).estadisticas.distancia;
    expect(conError).toBeCloseTo(sinError, -1);
  });

  it('parte en tramos un salto grande sin puntos (teleférico) y no lo cuenta', () => {
    const abajo = recto(40, 1.2);
    const arriba = recto(40, 1.2, 5, 40 * 5 + 600, 43.13); // ~3 km más al norte, 10 min después
    const r = procesarGpx(gpx([...abajo, ...arriba]));
    expect(r.tramos).toHaveLength(2);
    expect(r.estadisticas.distancia).toBeLessThan(500);
    expect(r.estadisticas.pausas).toHaveLength(1);
  });

  it('cuenta como pausa un rato largo parado con el reloj grabando', () => {
    const andar = recto(60, 1.2);
    const [lat, lon] = andar[andar.length - 1];
    const parado: [number, number, number, number][] = Array.from({ length: 80 }, (_, i) => [
      lat + (i % 2) * 0.00001, // se mueve ~1 m por el ruido del GPS
      lon,
      1000,
      60 * 5 + (i + 1) * 5,
    ]);
    const seguir = recto(60, 1.2, 5, 60 * 5 + 80 * 5 + 5, lat);
    const e = procesarGpx(gpx([...andar, ...parado, ...seguir])).estadisticas;
    expect(e.pausas).toHaveLength(1);
    expect(e.pausas[0].duracion).toBeGreaterThanOrEqual(5 * 60);
    expect(min(e.tiempoMovimiento)).toBeLessThan(min(e.tiempoTotal) - 5);
  });

  it('quita el ruido del altímetro en llano', () => {
    let semilla = 7;
    const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647) * 2 - 1;
    const pts = recto(400, 1.2).map(([la, lo, , s]): [number, number, number, number] => [
      la,
      lo,
      1000 + 2 * azar(), // ruido de ±2 m en 2,4 km de llano
      s,
    ]);
    const xml = gpx(pts);
    const e = procesarGpx(xml).estadisticas;
    let crudo = 0;
    for (let i = 1; i < pts.length; i++) crudo += Math.max(0, pts[i][2] - pts[i - 1][2]);
    expect(crudo).toBeGreaterThan(250);
    expect(e.desnivelPositivo).toBeLessThan(10);
    expect(e.desnivelNegativo).toBeLessThan(10);
  });
});

describe('lector de GPX', () => {
  it('lee nombre, fecha y puntos, y acepta trkpt sin hora ni altitud', () => {
    const r = leerGpx(
      `<gpx><trk><name>A &amp; B</name><trkseg><trkpt lon="-4.7" lat="43.1"/><trkpt lat="43.2" lon="-4.8"><ele>500</ele></trkpt></trkseg></trk></gpx>`,
    );
    expect(r.nombre).toBe('A & B');
    expect(r.fecha).toBeNull();
    expect(r.segmentos[0]).toEqual([
      { lat: 43.1, lon: -4.7, ele: null, t: null },
      { lat: 43.2, lon: -4.8, ele: 500, t: null },
    ]);
  });

  it('procesa un GPX sin horas: sin tiempos, pero con distancia y desnivel', () => {
    const r = procesarGpx(
      `<gpx><trk><trkseg><trkpt lat="43.1" lon="-4.7"><ele>500</ele></trkpt><trkpt lat="43.11" lon="-4.7"><ele>600</ele></trkpt></trkseg></trk></gpx>`,
    );
    expect(r.estadisticas.tiempoTotal).toBeNull();
    expect(r.estadisticas.tiempoMovimiento).toBeNull();
    expect(r.estadisticas.distancia).toBeGreaterThan(1000);
    expect(r.tramos[0][0][3]).toBeNull();
  });

  it('rechaza lo que no es un GPX o no tiene puntos', () => {
    expect(() => leerGpx('<html></html>')).toThrow(ErrorGpx);
    expect(() => leerGpx('<gpx><trk><trkseg></trkseg></trk></gpx>')).toThrow(ErrorGpx);
  });
});

describe('simplificar', () => {
  it('conserva un pico de altitud aunque esté en línea recta', () => {
    const pts: Punto[] = Array.from({ length: 21 }, (_, i) => [43.1 + i * 0.0001, -4.7, i === 10 ? 1050 : 1000, i]);
    const s = simplificar(pts, 4);
    expect(s.map((p) => p[2])).toContain(1050);
    expect(s.map((p) => p[3])).toEqual([0, 9, 10, 11, 20]); // el pico y sus dos pies
  });
});
