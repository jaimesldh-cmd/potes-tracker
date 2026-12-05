import type { Estado } from '../estado';
import type { Ruta } from '../store/tipos';
import { desnivel, kilometros } from './formato';
import { textoLugar } from './navegacion';

/**
 * Lista de rutas (como en el prototipo de Manuel): casilla para mostrar u ocultar
 * cada ruta, botones «Todas» y «Ninguna» y el contador «N de M visibles».
 * Tocar el nombre abre la ficha.
 */
export class ListaRutas {
  private casillas = new Map<string, HTMLInputElement>();
  private contador!: HTMLElement;
  private botonTodas!: HTMLButtonElement;
  private botonNinguna!: HTMLButtonElement;

  constructor(
    private readonly contenedor: HTMLElement,
    private readonly estado: Estado,
  ) {
    estado.alCambiar(() => this.actualizar());
  }

  /** Construye la lista. Se llama una vez, al cargar las rutas. */
  construir(): void {
    const rutas = this.estado.rutas;
    this.contenedor.replaceChildren();
    this.casillas.clear();

    if (rutas.length === 0) {
      this.contenedor.append(parrafo('Todavía no hay rutas cargadas.'));
      return;
    }

    const barra = document.createElement('div');
    barra.className = 'lista-rutas__barra';
    barra.innerHTML = `
      <button type="button" class="boton boton--pequeno" data-accion="todas">Todas</button>
      <button type="button" class="boton boton--pequeno" data-accion="ninguna">Ninguna</button>
      <span class="lista-rutas__contador" aria-live="polite"></span>`;
    this.botonTodas = barra.querySelector('[data-accion="todas"]')!;
    this.botonNinguna = barra.querySelector('[data-accion="ninguna"]')!;
    this.contador = barra.querySelector('.lista-rutas__contador')!;
    this.botonTodas.addEventListener('click', () => this.estado.mostrarTodas());
    this.botonNinguna.addEventListener('click', () => this.estado.ocultarTodas());

    const lista = document.createElement('ul');
    lista.className = 'lista-rutas';
    for (const ruta of rutas) {
      const e = ruta.estadisticas;
      const item = document.createElement('li');
      item.className = 'lista-rutas__fila';
      item.dataset.ruta = ruta.id;
      item.innerHTML = `
        <label class="lista-rutas__casilla">
          <input type="checkbox" />
          <span class="lista-rutas__color" aria-hidden="true"></span>
        </label>
        <button type="button" class="lista-rutas__ruta">
          <span class="lista-rutas__nombre"></span>
          <span class="lista-rutas__datos">${kilometros(e.distancia)} · ${desnivel(e.desnivelPositivo, e.desnivelNegativo)}</span>
          <span class="lista-rutas__lugar"></span>
          <span class="lista-rutas__etiquetas"></span>
        </button>`;
      const casilla = item.querySelector('input')!;
      casilla.setAttribute('aria-label', `Mostrar ${ruta.nombre} en el mapa`);
      casilla.addEventListener('change', () => this.estado.fijarVisible(ruta.id, casilla.checked));
      item.querySelector<HTMLElement>('.lista-rutas__color')!.style.background = ruta.color;
      item.querySelector('.lista-rutas__nombre')!.textContent = ruta.nombre;
      const desde = textoLugar(ruta.lugares?.inicio ?? null);
      const lugar = item.querySelector<HTMLElement>('.lista-rutas__lugar')!;
      if (desde) lugar.textContent = desde.startsWith('cerca de') ? `Sale ${desde}` : `Sale de ${desde}`;
      else lugar.remove();
      pintarEtiquetas(item.querySelector<HTMLElement>('.lista-rutas__etiquetas')!, ruta);
      item.querySelector('button')!.addEventListener('click', () => this.estado.seleccionar(ruta.id));
      this.casillas.set(ruta.id, casilla);
      lista.append(item);
    }

    this.contenedor.append(barra, lista);
    this.actualizar();
  }

  private actualizar(): void {
    if (this.casillas.size === 0) return;
    for (const [id, casilla] of this.casillas) casilla.checked = this.estado.esVisible(id);
    const n = this.estado.visibles.size;
    const total = this.estado.rutas.length;
    this.contador.textContent = `${n} de ${total} visibles`;
    this.botonTodas.disabled = n === total;
    this.botonNinguna.disabled = n === 0;
  }
}

/**
 * Características que salen solas de OpenStreetMap (sección 6.6 del CLAUDE.md):
 * fuentes y refugios junto al camino.
 */
export function pintarEtiquetas(contenedor: HTMLElement, ruta: Ruta): void {
  const agua = (ruta.enRuta ?? []).filter((s) => s.capa === 'agua').length;
  const refugios = (ruta.enRuta ?? []).filter((s) => s.capa === 'refugios').length;
  const etiquetas: [string, string][] = [];
  if (agua) etiquetas.push([agua === 1 ? '1 fuente' : `${agua} fuentes`, '#1c7ed6']);
  if (refugios) etiquetas.push([refugios === 1 ? '1 refugio' : `${refugios} refugios`, '#7a3e1d']);
  if (etiquetas.length === 0) {
    contenedor.remove();
    return;
  }
  for (const [texto, color] of etiquetas) {
    const e = document.createElement('span');
    e.className = 'etiqueta';
    e.style.setProperty('--color-etiqueta', color);
    e.textContent = texto;
    contenedor.append(e);
  }
}

export function pintarErrorRutas(contenedor: HTMLElement, mensaje: string): void {
  contenedor.replaceChildren(parrafo(mensaje));
}

function parrafo(texto: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = 'seccion__vacia';
  p.textContent = texto;
  return p;
}
