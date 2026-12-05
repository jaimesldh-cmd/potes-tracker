import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { validarRutas } from './validar';

const gpx = new Set(['a.gpx']);
const buena = { id: 'mi-ruta', nombre: 'Mi ruta', gpx: ['a.gpx'], color: '#d9480f' };

describe('validarRutas', () => {
  it('acepta una ruta correcta', () => {
    expect(validarRutas([buena], gpx)).toEqual([]);
  });

  it('explica cada error en español', () => {
    const errores = validarRutas(
      [buena, { ...buena }, { id: 'Ruta Mala', nombre: '', gpx: ['b.gpx'], color: 'rojo', tipo: 'otro' }],
      gpx,
    );
    expect(errores).toEqual([
      'Ruta 2 («mi-ruta»): el id está repetido.',
      expect.stringContaining('«id» debe ir en minúsculas'),
      expect.stringContaining('falta «nombre»'),
      expect.stringContaining('«color»'),
      'Ruta 3 («Ruta Mala»): no existe data/gpx/b.gpx.',
      expect.stringContaining('«tipo»'),
    ]);
  });

  it('data/rutas.json del proyecto es válido', () => {
    const datos = JSON.parse(readFileSync(new URL('../../data/rutas.json', import.meta.url), 'utf8'));
    const disponibles = new Set(readdirSync(new URL('../../data/gpx/', import.meta.url)));
    expect(validarRutas(datos, disponibles)).toEqual([]);
  });
});
