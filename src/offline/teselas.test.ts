import { describe, expect, it } from 'vitest';
import { CAJA_ZONA } from '../config';
import { teselaDe, teselasDeCaja, urlDePlantilla } from './teselas';

describe('teselas', () => {
  it('calcula la tesela de un punto como Leaflet', () => {
    // Hotel del Oso a zoom 14.
    expect(teselaDe(43.11517, -4.72899, 14)).toEqual({ x: 7976, y: 6013 });
  });

  it('cuenta las teselas de Picos entre los zoom 10 y 15', () => {
    const t = teselasDeCaja(CAJA_ZONA, 10, 15);
    expect(t).toHaveLength(2932);
    expect(t.filter((x) => x.z === 15)).toHaveLength(2145);
  });

  it('rellena la plantilla de URL', () => {
    expect(urlDePlantilla('https://x/{z}/{x}/{y}.png?m={z}', { x: 1, y: 2, z: 3 })).toBe('https://x/3/1/2.png?m=3');
    expect(urlDePlantilla('https://{s}.t/{z}', { x: 0, y: 0, z: 4 }, 'b')).toBe('https://b.t/4');
  });
});
