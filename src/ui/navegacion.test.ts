import { describe, expect, it } from 'vitest';
import { destinoFinal, destinoInicio, enlacesNavegacion, textoSalidaLlegada } from './navegacion';
import type { Ruta } from '../store/tipos';

const base = { inicio: [43.1, -4.8], final: [43.2, -4.7], lugares: { inicio: null, final: null } } as unknown as Ruta;

describe('navegación', () => {
  it('cuatro apps con el destino', () => {
    const e = enlacesNavegacion(43.1, -4.8, 'Inicio: Ruta');
    expect(e.map((x) => x.nombre)).toEqual(['Google Maps', 'Waze', 'Apple Maps', 'Otra app (Android)']);
    expect(e.every((x) => x.url.includes('43.1,-4.8'))).toBe(true);
  });

  it('«Ir al inicio» prefiere el aparcamiento; «Ir al final», el final de la logística', () => {
    expect(destinoInicio(base)).toMatchObject({ lat: 43.1, lon: -4.8, descripcion: 'Primer punto de la ruta' });
    const conLogistica = {
      ...base,
      logistica: { aparcamiento: { nombre: 'Teleférico', lat: 43.15, lon: -4.81 }, final: { nombre: 'Hotel', lat: 43.11, lon: -4.72 } },
    } as Ruta;
    expect(destinoInicio(conLogistica)).toEqual({ lat: 43.15, lon: -4.81, descripcion: 'Aparcamiento: Teleférico' });
    expect(destinoFinal(conLogistica)).toEqual({ lat: 43.11, lon: -4.72, descripcion: 'Hotel' });
    // Un aparcamiento sin coordenadas no sirve de destino.
    const sinCoords = { ...base, logistica: { aparcamiento: { nombre: 'X' } } } as Ruta;
    expect(destinoInicio(sinCoords).descripcion).toBe('Primer punto de la ruta');
  });

  it('texto de salida y llegada', () => {
    const r = (ini: [string, number] | null, fin: [string, number] | null) =>
      textoSalidaLlegada({
        ...base,
        lugares: {
          inicio: ini && { nombre: ini[0], distancia: ini[1] },
          final: fin && { nombre: fin[0], distancia: fin[1] },
        },
      } as Ruta);
    expect(r(['Fuente Dé', 160], ['Hotel del Oso', 50])).toBe('Sale de Fuente Dé · llega al Hotel del Oso');
    expect(r(['Congarna', 850], ['Potes', 130])).toBe('Sale cerca de Congarna · llega a Potes');
    expect(r(['Pido', 100], ['Pido', 120])).toBe('Sale de Pido · llega a Pido'); // inicio y final lejos
    const circular = { ...base, final: base.inicio, lugares: { inicio: { nombre: 'Pido', distancia: 100 }, final: { nombre: 'Pido', distancia: 120 } } } as unknown as Ruta;
    expect(textoSalidaLlegada(circular)).toBe('Sale de Pido · vuelve al mismo sitio');
    expect(r(['Tama', 100], ['Ojedo', 900])).toBe('Sale de Tama · llega cerca de Ojedo');
    // En plena montaña, a más de 2 km del pueblo, no se nombra.
    expect(r(['Sotres', 4500], ['Lon', 3800])).toBeNull();
    expect(r(null, null)).toBeNull();
  });
});
