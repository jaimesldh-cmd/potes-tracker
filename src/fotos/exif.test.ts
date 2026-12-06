import { describe, expect, it } from 'vitest';
import { fechaExif, leerExif } from './exif';

/** Monta un JPEG mínimo con EXIF (orden Motorola o Intel) para las pruebas. */
function jpegConExif(o: { intel?: boolean; fecha?: string; zona?: string; lat?: [number, number, number, string]; lon?: [number, number, number, string] }): ArrayBuffer {
  const intel = !!o.intel;
  const bytes: number[] = [];
  const u16 = (n: number) => (intel ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) => (intel ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24] : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0)).concat(0);

  // TIFF: cabecera (8) + IFD0 en 8.
  const tiff: number[] = [...(intel ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8)];
  const datos: number[] = []; // zona de valores largos, al final
  const entradas0: number[][] = [];
  const ifd0Tam = 2 + 2 * 12 + 4;
  const exifPos = 8 + ifd0Tam;
  const exifTam = 2 + 2 * 12 + 4;
  const gpsPos = exifPos + exifTam;
  const gpsTam = 2 + 4 * 12 + 4;
  const datosPos = gpsPos + gpsTam;
  const poner = (b: number[]) => {
    const p = datosPos + datos.length;
    datos.push(...b);
    return p;
  };
  const entrada = (tag: number, tipo: number, cuantos: number, valor: number[]) => {
    const enLinea = valor.length <= 4;
    const v = enLinea ? [...valor, 0, 0, 0, 0].slice(0, 4) : u32(poner(valor));
    return [...u16(tag), ...u16(tipo), ...u32(cuantos), ...v];
  };
  entradas0.push(entrada(0x8769, 4, 1, u32(exifPos)), entrada(0x8825, 4, 1, u32(gpsPos)));
  const fecha = ascii(o.fecha ?? '');
  const zona = ascii(o.zona ?? '');
  const exifEntradas = [entrada(0x9003, 2, fecha.length, fecha), entrada(0x9011, 2, zona.length, zona)];
  const racional = (g: number, m: number, s: number) => [...u32(g), ...u32(1), ...u32(m), ...u32(1), ...u32(Math.round(s * 100)), ...u32(100)];
  const gpsEntradas = o.lat && o.lon
    ? [
        entrada(1, 2, 2, ascii(o.lat[3])),
        entrada(2, 5, 3, racional(o.lat[0], o.lat[1], o.lat[2])),
        entrada(3, 2, 2, ascii(o.lon[3])),
        entrada(4, 5, 3, racional(o.lon[0], o.lon[1], o.lon[2])),
      ]
    : [entrada(0x1d, 2, 1, [0]), entrada(0x1d, 2, 1, [0]), entrada(0x1d, 2, 1, [0]), entrada(0x1d, 2, 1, [0])];

  tiff.push(...u16(2), ...entradas0.flat(), ...u32(0));
  tiff.push(...u16(2), ...exifEntradas.flat(), ...u32(0));
  tiff.push(...u16(4), ...gpsEntradas.flat(), ...u32(0));
  tiff.push(...datos);

  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const largo = app1.length + 2;
  bytes.push(0xff, 0xd8, 0xff, 0xe1, largo >> 8, largo & 255, ...app1, 0xff, 0xda, 0, 2, 0xff, 0xd9);
  return new Uint8Array(bytes).buffer;
}

describe('EXIF', () => {
  it('lee el GPS y la hora con su zona (Motorola)', () => {
    const d = leerExif(jpegConExif({ fecha: '2023:11:09 13:05:00', zona: '+01:00', lat: [43, 8, 40.92, 'N'], lon: [4, 48, 35.03, 'W'] }));
    expect(d.lat).toBeCloseTo(43.1447, 4);
    expect(d.lon).toBeCloseTo(-4.80973, 4);
    expect(d.fecha?.toISOString()).toBe('2023-11-09T12:05:00.000Z');
  });

  it('lee el orden Intel y, sin zona, toma la hora de Madrid', () => {
    const d = leerExif(jpegConExif({ intel: true, fecha: '2024:08:03 10:00:00' }));
    expect(d.lat).toBeNull();
    // En agosto Madrid va 2 h por delante de UTC.
    expect(d.fecha?.toISOString()).toBe('2024-08-03T08:00:00.000Z');
  });

  it('sin EXIF o con un archivo que no es JPEG devuelve vacío', () => {
    expect(leerExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer)).toEqual({ lat: null, lon: null, fecha: null });
    expect(leerExif(new TextEncoder().encode('hola').buffer as ArrayBuffer)).toEqual({ lat: null, lon: null, fecha: null });
  });

  it('fecha: invierno +1 h, verano +2 h, y basura → null', () => {
    expect(fechaExif('2023:01:15 12:00:00', null)?.toISOString()).toBe('2023-01-15T11:00:00.000Z');
    expect(fechaExif('2023:07:15 12:00:00', null)?.toISOString()).toBe('2023-07-15T10:00:00.000Z');
    expect(fechaExif('0000:00:00 00:00:00', null)).toBeNull();
    expect(fechaExif('cosas', null)).toBeNull();
  });
});
