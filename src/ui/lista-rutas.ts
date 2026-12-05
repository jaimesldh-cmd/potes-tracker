import type { Ruta } from '../store/tipos';
import { desnivel, kilometros } from './formato';

/**
 * Lista sencilla de rutas en el panel. En la fase 3 se convierte en la lista de
 * Manuel, con casillas, «Todas», «Ninguna» y contador.
 */
export function pintarListaRutas(contenedor: HTMLElement, rutas: Ruta[], alElegir: (r: Ruta) => void): void {
  contenedor.replaceChildren();

  if (rutas.length === 0) {
    const vacia = document.createElement('p');
    vacia.className = 'seccion__vacia';
    vacia.textContent = 'Todavía no hay rutas cargadas.';
    contenedor.append(vacia);
    return;
  }

  const lista = document.createElement('ul');
  lista.className = 'lista-rutas';
  for (const ruta of rutas) {
    const e = ruta.estadisticas;
    const item = document.createElement('li');
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'lista-rutas__ruta';
    boton.innerHTML = `
      <span class="lista-rutas__color" aria-hidden="true"></span>
      <span class="lista-rutas__texto">
        <span class="lista-rutas__nombre"></span>
        <span class="lista-rutas__datos">${kilometros(e.distancia)} · ${desnivel(e.desnivelPositivo, e.desnivelNegativo)}</span>
      </span>`;
    boton.querySelector<HTMLElement>('.lista-rutas__color')!.style.background = ruta.color;
    boton.querySelector('.lista-rutas__nombre')!.textContent = ruta.nombre;
    boton.addEventListener('click', () => alElegir(ruta));
    item.append(boton);
    lista.append(item);
  }
  contenedor.append(lista);
}

export function pintarErrorRutas(contenedor: HTMLElement, mensaje: string): void {
  const p = document.createElement('p');
  p.className = 'seccion__vacia';
  p.textContent = mensaje;
  contenedor.replaceChildren(p);
}
