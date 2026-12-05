import type { Estado } from '../estado';
import type { Ruta } from '../store/tipos';
import { desnivel, duracion, fecha, kilometros, numero } from './formato';
import { Perfil } from './perfil';

/**
 * Ficha de la ruta seleccionada: nombre, fecha, longitud, tiempos, desnivel y
 * perfil de altitud, con una × para cerrarla y deseleccionar. Debajo, «Ir al
 * inicio» (Google Maps, Waze, Apple Maps o la app de Android) y «Solo esta».
 */
export class Ficha {
  private perfil: Perfil;
  private mostrada: string | null = null;

  constructor(
    private readonly contenedor: HTMLElement,
    private readonly estado: Estado,
    alMoverCursor: (posicion: [number, number] | null) => void,
  ) {
    contenedor.innerHTML = `
      <header class="ficha__cabecera">
        <span class="ficha__color" aria-hidden="true"></span>
        <h2 class="ficha__nombre" tabindex="-1"></h2>
        <button type="button" class="ficha__cerrar" aria-label="Cerrar la ficha">×</button>
      </header>
      <dl class="ficha__datos"></dl>
      <div class="ficha__perfil" aria-label="Perfil de altitud"></div>
      <div class="ficha__acciones">
        <details class="ir-a">
          <summary class="boton boton--principal">Ir al inicio</summary>
          <ul class="ir-a__opciones"></ul>
        </details>
        <button type="button" class="boton" data-accion="solo-esta">Solo esta</button>
      </div>`;

    this.perfil = new Perfil(contenedor.querySelector('.ficha__perfil')!, alMoverCursor);
    contenedor.querySelector('.ficha__cerrar')!.addEventListener('click', () => estado.seleccionar(null));
    contenedor.querySelector('[data-accion="solo-esta"]')!.addEventListener('click', () => {
      if (this.mostrada) estado.soloEsta(this.mostrada);
    });
    contenedor.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') estado.seleccionar(null);
    });
  }

  /** Pinta la ruta si ha cambiado. Devuelve true si es una ruta nueva. */
  mostrar(ruta: Ruta): boolean {
    this.actualizarSoloEsta(ruta);
    if (this.mostrada === ruta.id) return false;
    this.mostrada = ruta.id;

    const c = this.contenedor;
    const e = ruta.estadisticas;
    c.querySelector<HTMLElement>('.ficha__color')!.style.background = ruta.color;
    c.querySelector('.ficha__nombre')!.textContent = ruta.nombre;

    const datos: [string, string][] = [
      ['Fecha', fecha(ruta.fecha)],
      ['Longitud', kilometros(e.distancia)],
      ['Desnivel', desnivel(e.desnivelPositivo, e.desnivelNegativo)],
      ['Tiempo total', duracion(e.tiempoTotal)],
      ['En movimiento', duracion(e.tiempoMovimiento)],
      ['Altitud', `${numero(e.altitudMinima)} – ${numero(e.altitudMaxima)} m`],
    ];
    const dl = c.querySelector('.ficha__datos')!;
    dl.replaceChildren();
    for (const [nombre, valor] of datos) {
      const grupo = document.createElement('div');
      grupo.className = 'ficha__dato';
      const dt = document.createElement('dt');
      dt.textContent = nombre;
      const dd = document.createElement('dd');
      dd.textContent = valor;
      grupo.append(dt, dd);
      dl.append(grupo);
    }

    this.pintarIrA(ruta);
    c.querySelector<HTMLDetailsElement>('.ir-a')!.open = false;
    this.perfil.mostrar(ruta);
    return true;
  }

  olvidar(): void {
    this.mostrada = null;
  }

  enfocar(): void {
    this.contenedor.querySelector<HTMLElement>('.ficha__nombre')!.focus({ preventScroll: true });
  }

  private actualizarSoloEsta(ruta: Ruta): void {
    const boton = this.contenedor.querySelector<HTMLButtonElement>('[data-accion="solo-esta"]')!;
    const yaSola = this.estado.visibles.size === 1 && this.estado.esVisible(ruta.id);
    boton.disabled = yaSola;
  }

  private pintarIrA(ruta: Ruta): void {
    const [lat, lon] = ruta.inicio;
    const destino = `${lat},${lon}`;
    const etiqueta = encodeURIComponent(`Inicio: ${ruta.nombre}`);
    const opciones: [string, string][] = [
      ['Google Maps', `https://www.google.com/maps/dir/?api=1&destination=${destino}`],
      ['Waze', `https://waze.com/ul?ll=${destino}&navigate=yes`],
      ['Apple Maps', `https://maps.apple.com/?daddr=${destino}&q=${etiqueta}`],
      ['Otra app (Android)', `geo:${destino}?q=${destino}(${etiqueta})`],
    ];
    const ul = this.contenedor.querySelector('.ir-a__opciones')!;
    ul.replaceChildren();
    for (const [nombre, url] of opciones) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'boton ir-a__opcion';
      a.href = url;
      a.textContent = nombre;
      if (url.startsWith('http')) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
      li.append(a);
      ul.append(li);
    }
  }
}
