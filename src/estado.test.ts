import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Estado } from './estado';
import type { Ruta } from './store/tipos';

const ruta = (id: string) => ({ id }) as Ruta;

// localStorage mínimo para Node.
const almacen = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => almacen.get(k) ?? null,
  setItem: (k: string, v: string) => almacen.set(k, v),
});

describe('Estado', () => {
  beforeEach(() => almacen.clear());

  it('todas visibles al principio; recuerda las ocultas y las nuevas salen visibles', () => {
    const e = new Estado();
    e.cargar([ruta('a'), ruta('b')]);
    expect([...e.visibles]).toEqual(['a', 'b']);
    e.fijarVisible('a', false);

    const otra = new Estado();
    otra.cargar([ruta('a'), ruta('b'), ruta('c')]);
    expect([...otra.visibles]).toEqual(['b', 'c']);
  });

  it('Todas, Ninguna y Solo esta', () => {
    const e = new Estado();
    e.cargar([ruta('a'), ruta('b'), ruta('c')]);
    e.soloEsta('b');
    expect([...e.visibles]).toEqual(['b']);
    e.mostrarTodas();
    expect(e.visibles.size).toBe(3);
    e.seleccionar('a');
    e.ocultarTodas();
    expect(e.visibles.size).toBe(0);
    expect(e.seleccionada).toBeNull();
  });

  it('seleccionar muestra la ruta; ocultarla cierra la ficha', () => {
    const e = new Estado();
    e.cargar([ruta('a'), ruta('b')]);
    e.ocultarTodas();
    e.seleccionar('a');
    expect(e.esVisible('a')).toBe(true);
    e.fijarVisible('a', false);
    expect(e.seleccionada).toBeNull();
  });

  it('avisa a los suscriptores', () => {
    const e = new Estado();
    const oyente = vi.fn();
    e.alCambiar(oyente);
    e.cargar([ruta('a')]);
    e.seleccionar('a');
    expect(oyente).toHaveBeenCalledTimes(2);
  });
});
