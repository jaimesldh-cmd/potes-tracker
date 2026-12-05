import { describe, expect, it } from 'vitest';
import { enKm, pasoEje, puntosPerfil } from './perfil-datos';
import type { Ruta } from '../store/tipos';

// Dos tramos en línea recta hacia el norte: 0,1° de latitud ≈ 11,1 km cada uno.
const ruta = {
  tramos: [
    [
      [43.0, -4.7, 1000, 0],
      [43.1, -4.7, 1200, 100],
    ],
    [
      [43.5, -4.7, 2000, 200],
      [43.6, -4.7, 1800, 300],
    ],
  ],
} as unknown as Ruta;

describe('perfil de altitud', () => {
  it('los km siguen entre tramos sin contar el salto', () => {
    const p = puntosPerfil(ruta);
    expect(p.map((x) => Math.round(x.km))).toEqual([0, 11, 11, 22]);
  });

  it('interpola altitud y posición dentro de un tramo', () => {
    const p = puntosPerfil(ruta);
    const mitad = enKm(p, p[1].km / 2);
    expect(mitad.ele).toBeCloseTo(1100, 0);
    expect(mitad.lat).toBeCloseTo(43.05, 3);
    expect(enKm(p, -1)).toBe(p[0]);
    expect(enKm(p, 999)).toBe(p[3]);
  });

  it('elige pasos de eje razonables', () => {
    expect(pasoEje(16.8, 6, [0.5, 1, 2, 5, 10])).toBe(5);
    expect(pasoEje(2.9, 6, [0.5, 1, 2, 5, 10])).toBe(0.5);
    expect(pasoEje(800, 4, [50, 100, 200, 250, 500])).toBe(200);
  });
});

describe('lineasHastaKm', () => {
  it('corta el trazado en el km y separa los tramos', async () => {
    const { lineasHastaKm } = await import('./perfil-datos');
    const puntos = [0, 1, 2, 3].map((i) => ({ km: i, ele: 0, lat: i, lon: 0, tramo: i < 2 ? 0 : 1 }));
    expect(lineasHastaKm(puntos, 2.5)).toEqual([
      [[0, 0], [1, 0]],
      [[2, 0], [2.5, 0]],
    ]);
    expect(lineasHastaKm(puntos, 0)).toEqual([[[0, 0], [0, 0]]]);
  });
});
