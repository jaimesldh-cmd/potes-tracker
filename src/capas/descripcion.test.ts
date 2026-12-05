import { describe, expect, it } from 'vitest';
import { describir } from './descripcion';

describe('popups de las capas', () => {
  it('refugio con altitud, teléfono y web', () => {
    const d = describir('refugios', {
      id: 'n1',
      lat: 0,
      lon: 0,
      t: { name: 'Refugio de Áliva', tourism: 'alpine_hut', ele: '1666', phone: '+34 942 73 09 99', website: 'https://example.org' },
    });
    expect(d.titulo).toBe('Refugio de Áliva');
    expect(d.lineas).toEqual(['Refugio', 'Altitud: 1.666 m', 'Refugio de montaña, normalmente guardado.']);
    expect(d.enlaces).toEqual([
      { texto: 'Llamar: +34 942 73 09 99', url: 'tel:+34942730999' },
      { texto: 'Web', url: 'https://example.org' },
    ]);
  });

  it('fuente: avisa siempre de que la potabilidad no está garantizada', () => {
    const potable = describir('agua', { id: 'n2', lat: 0, lon: 0, t: { amenity: 'drinking_water' } });
    expect(potable.titulo).toBe('Fuente');
    expect(potable.lineas.at(-1)).toContain('no está garantizada');
    const manantial = describir('agua', { id: 'n3', lat: 0, lon: 0, t: { natural: 'spring', drinking_water: 'no' } });
    expect(manantial.titulo).toBe('Manantial');
    expect(manantial.lineas).toContain('No potable.');
    const desconocida = describir('agua', { id: 'n4', lat: 0, lon: 0, t: { natural: 'spring' } });
    expect(desconocida.lineas).toContain('Potabilidad desconocida.');
  });

  it('no enlaza webs que no sean http', () => {
    const d = describir('miradores', { id: 'n5', lat: 0, lon: 0, t: { website: 'javascript:alert(1)' } });
    expect(d.enlaces).toEqual([]);
  });
});
