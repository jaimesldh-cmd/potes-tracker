import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ArchivoRutas } from '../store/tipos';
import { puntosPerfil } from '../ui/perfil-datos';
import { situarFoto } from './situar';

const { rutas } = JSON.parse(readFileSync('public/data/rutas.procesadas.json', 'utf8')) as ArchivoRutas;
const ruta = rutas.find((r) => r.id === 'fuente-de-cosgaya')!;
const puntos = puntosPerfil(ruta);

describe('situar fotos en la ruta', () => {
  it('por GPS, cerca del camino: el km del punto más cercano', () => {
    const p = puntos[Math.floor(puntos.length / 2)];
    const s = situarFoto(ruta, puntos, { lat: p.lat + 0.0003, lon: p.lon, fecha: null });
    expect(s?.como).toBe('gps');
    expect(s?.km).toBeCloseTo(p.km, 0);
  });

  it('por GPS, lejos del camino: fuera de la ruta, en su sitio real', () => {
    const s = situarFoto(ruta, puntos, { lat: 43.2, lon: -4.6, fecha: null });
    expect(s).toEqual({ km: null, lat: 43.2, lon: -4.6, como: 'gps' });
  });

  it('por la hora, si es de la misma salida que el GPX', () => {
    const inicio = new Date(ruta.fecha!).getTime();
    const s = situarFoto(ruta, puntos, { lat: null, lon: null, fecha: new Date(inicio + 2 * 3600_000) });
    expect(s?.como).toBe('hora');
    expect(s!.km).toBeGreaterThan(1);
    expect(s!.km).toBeLessThan(ruta.estadisticas.distancia / 1000);
  });

  it('sin GPS y de otro día: hay que ponerla a mano', () => {
    expect(situarFoto(ruta, puntos, { lat: null, lon: null, fecha: new Date('2025-08-01T10:00:00Z') })).toBeNull();
    expect(situarFoto(ruta, puntos, { lat: null, lon: null, fecha: null })).toBeNull();
  });
});
