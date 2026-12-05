import { describe, expect, it } from 'vitest';
import { lugarMasCercano, sitiosEnRuta } from './cercanos';
import type { Punto } from '../gpx/tipos';
import type { Sitio } from './tipos';

// Ruta recta hacia el este a lo largo del paralelo 43.1, unos 8 km.
const tramo: Punto[] = Array.from({ length: 11 }, (_, i) => [43.1, -4.8 + i * 0.01, 1000, i * 60]);
const sitio = (id: string, lat: number, lon: number, name?: string): Sitio => ({
  id,
  lat,
  lon,
  t: name ? { name } : {},
});

describe('sitiosEnRuta', () => {
  it('encuentra los sitios a menos de 150 m con su km, ordenados', () => {
    const r = sitiosEnRuta(
      [tramo],
      [
        { capa: 'agua', sitio: sitio('n1', 43.1009, -4.75) }, // ~100 m al norte, km ~4
        { capa: 'refugios', sitio: sitio('n2', 43.1, -4.79) }, // encima, km ~0,8
        { capa: 'agua', sitio: sitio('n3', 43.103, -4.75) }, // ~330 m: fuera
      ],
      150,
    );
    expect(r.map((s) => s.id)).toEqual(['n2', 'n1']);
    expect(r[0].km).toBeCloseTo(0.8, 1);
    expect(r[1].km).toBeCloseTo(4.1, 1);
    expect(r[1].distancia).toBeGreaterThan(90);
    expect(r[1].distancia).toBeLessThan(110);
  });

  it('los km siguen entre tramos', () => {
    const segundo: Punto[] = tramo.map(([lat, lon, e, t]) => [lat + 0.05, lon, e, t]);
    const r = sitiosEnRuta([tramo, segundo], [{ capa: 'agua', sitio: sitio('n1', 43.15, -4.8) }], 150);
    expect(r[0].km).toBeCloseTo(8.1, 1);
  });
});

describe('lugarMasCercano', () => {
  const pueblos = [sitio('n1', 43.1, -4.7, 'Cosgaya'), sitio('n2', 43.11, -4.7, 'Areños'), sitio('n3', 43, -4, '')];
  it('el pueblo más cercano', () => {
    expect(lugarMasCercano(43.109, -4.7, pueblos)?.nombre).toBe('Areños');
  });
  it('el hotel gana si está muy cerca', () => {
    const hotel = [{ nombre: 'Hotel del Oso', lat: 43.1085, lon: -4.7 }];
    expect(lugarMasCercano(43.109, -4.7, pueblos, hotel)).toEqual({ nombre: 'Hotel del Oso', distancia: 56 });
    expect(lugarMasCercano(43.2, -4.7, pueblos, hotel)?.nombre).toBe('Areños');
  });
});
