import { describe, expect, it } from 'vitest';
import type { Punto } from '../gpx/tipos';
import type { PuntoPerfil } from '../ui/perfil-datos';
import { calcularProgreso, puntoMasCercano } from './progreso';
import { RITMO_POR_DEFECTO, calcularRitmo, tiempoEstimado } from './ritmo';

const M = 1 / 111_320; // un metro en grados de latitud

/** Ruta recta hacia el norte: 11 puntos cada 100 m, subiendo 10 m cada uno. */
function recta(): PuntoPerfil[] {
  return Array.from({ length: 11 }, (_, i) => ({ km: i / 10, lat: 43 + i * 100 * M, lon: -4.7, ele: 1000 + i * 10, tramo: 0 }));
}

describe('puntoMasCercano', () => {
  it('proyecta sobre el segmento y da la distancia al camino', () => {
    const cos = Math.cos((43 * Math.PI) / 180);
    const p = puntoMasCercano(recta(), 43 + 250 * M, -4.7 + (40 * M) / cos);
    expect(p.km).toBeCloseTo(0.25, 3);
    expect(p.distancia).toBeCloseTo(40, 0);
    expect(p.ele).toBeCloseTo(1025, 1);
  });

  it('en una ida y vuelta, se queda con el km más cercano al anterior', () => {
    const ida = recta();
    const vuelta = ida
      .slice(0, -1)
      .reverse()
      .map((p, i) => ({ ...p, km: 1 + (i + 1) / 10 }));
    const puntos = [...ida, ...vuelta];
    expect(puntoMasCercano(puntos, 43 + 300 * M, -4.7, 0.2).km).toBeCloseTo(0.3, 2);
    expect(puntoMasCercano(puntos, 43 + 300 * M, -4.7, 1.6).km).toBeCloseTo(1.7, 2);
  });

  it('no une tramos separados (teleférico)', () => {
    const puntos = recta().map((p, i) => ({ ...p, tramo: i < 5 ? 0 : 1 }));
    const p = puntoMasCercano(puntos, 43 + 450 * M, -4.7);
    // Entre el punto 4 (tramo 0) y el 5 (tramo 1) no hay segmento: cae en uno de los dos.
    expect([0.4, 0.5]).toContain(Math.round(p.km * 10) / 10);
    expect(p.distancia).toBeCloseTo(50, 0);
  });
});

describe('calcularProgreso', () => {
  it('calcula lo hecho, lo que queda y la próxima fuente', () => {
    const fuentes = [
      { capa: 'agua' as const, id: 'a', km: 0.1, distancia: 10 },
      { capa: 'agua' as const, id: 'b', km: 0.8, distancia: 20 },
    ];
    const p = calcularProgreso(recta(), fuentes, RITMO_POR_DEFECTO, 43 + 300 * M, -4.7);
    expect(p.kmHechos).toBeCloseTo(0.3, 3);
    expect(p.kmQuedan).toBeCloseTo(0.7, 3);
    expect(p.subidaQueda).toBeCloseTo(70, 0);
    expect(p.bajadaQueda).toBe(0);
    expect(p.fuera).toBe(false);
    expect(p.lejos).toBe(false);
    expect(p.proximo?.sitio.id).toBe('b');
    expect(p.proximo?.faltan).toBeCloseTo(0.5, 3);
    expect(p.tiempoQueda).toBeCloseTo(tiempoEstimado(RITMO_POR_DEFECTO, 700, 70, 0), 0);
  });

  it('escala los km a la distancia real de la ruta', () => {
    const p = calcularProgreso(recta(), [], RITMO_POR_DEFECTO, 43 + 300 * M, -4.7, null, 1100);
    expect(p.kmTotal).toBeCloseTo(1.1, 3);
    expect(p.kmHechos).toBeCloseTo(0.33, 3);
    expect(p.kmQuedan).toBeCloseTo(0.77, 3);
    expect(p.enRuta.km).toBeCloseTo(0.3, 3);
  });

  it('avisa si te sales del camino o estás lejos', () => {
    const cos = Math.cos((43 * Math.PI) / 180);
    const fuera = calcularProgreso(recta(), [], RITMO_POR_DEFECTO, 43 + 300 * M, -4.7 + (150 * M) / cos);
    expect(fuera.fuera).toBe(true);
    expect(fuera.lejos).toBe(false);
    const lejos = calcularProgreso(recta(), [], RITMO_POR_DEFECTO, 43 - 5000 * M, -4.7);
    expect(lejos.lejos).toBe(true);
    expect(lejos.alInicio).toBeCloseTo(5000, -1);
  });
});

describe('calcularRitmo', () => {
  /** Tramo sintético: 1 m/s en llano y 10 s extra por metro de subida. */
  function tramoSintetico(): Punto[] {
    const puntos: Punto[] = [];
    let t = 0;
    let ele = 500;
    for (let i = 0; i < 400; i++) {
      const sube = i % 4 === 0 ? 2 : 0;
      if (i > 0) t += 10 + sube * 10;
      ele += sube;
      puntos.push([43 + i * 10 * M, -4.7, ele, t]);
    }
    return puntos;
  }

  it('saca el ritmo de los GPX con hora', () => {
    const r = calcularRitmo([{ tramos: [tramoSintetico()] }]);
    expect(r.origen).toBe('grupo');
    expect(r.llano).toBeCloseTo(1, 1);
    expect(r.subida).toBeCloseTo(10, 0);
  });

  it('sin horas, usa el ritmo por defecto', () => {
    const sinHora = tramoSintetico().map(([a, b, c]) => [a, b, c, null] as Punto);
    expect(calcularRitmo([{ tramos: [sinHora] }])).toEqual(RITMO_POR_DEFECTO);
  });
});
