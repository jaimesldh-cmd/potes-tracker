import { describe, expect, it } from 'vitest';
import { desnivel, duracion, fecha, kilometros, numero } from './formato';

describe('formato español', () => {
  it('números', () => {
    expect(numero(1020)).toBe('1.020');
    expect(numero(620)).toBe('620');
    expect(numero(1234567.89, 1)).toBe('1.234.567,9');
    expect(kilometros(10_800)).toBe('10,8 km');
    expect(kilometros(16_809)).toBe('16,8 km');
    expect(desnivel(620, 1020)).toBe('+620 / −1.020 m');
  });

  it('duraciones', () => {
    expect(duracion(6 * 3600 + 43 * 60)).toBe('6 h 43 min');
    expect(duracion(44 * 60)).toBe('44 min');
    expect(duracion(null)).toBe('—');
  });

  it('fechas en hora de España', () => {
    expect(fecha('2025-08-03T08:00:00Z')).toBe('3 ago 2025');
    expect(fecha('2023-11-09T23:30:00Z')).toBe('10 nov 2023');
  });
});
