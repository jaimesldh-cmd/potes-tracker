import type { Estado } from '../estado';
import type { Ruta } from '../store/tipos';
import { desnivel, kilometros } from './formato';
import { textoLugar } from './navegacion';

/**
 * Lista de rutas (como en el prototipo de Manuel): casilla para mostrar u ocultar
 * cada ruta, botones «Todas» y «Ninguna» y el contador «N de M visibles».
 * Tocar el nombre abre la ficha. El administrador puede arrastrar una ruta a la izquierda
 * para quitarla (pedido el 12 dic 2026).
 */

export interface OpcionesLista {
  /** ¿Puede quitar rutas? (solo el administrador). */
  puedeQuitar: () => boolean;
  quitar: (ruta: Ruta) => Promise<void>;
  renombrar: (ruta: Ruta, nombre: string) => Promise<void>;
}

/** Cuánto se desliza la fila para enseñar «Nombre» y «Quitar», en px. */
const ANCHO_QUITAR = 184;
export class ListaRutas {
  private casillas = new Map<string, HTMLInputElement>();
  private contador!: HTMLElement;
  private botonTodas!: HTMLButtonElement;
  private botonNinguna!: HTMLButtonElement;
  private ids = '';

  constructor(
    private readonly contenedor: HTMLElement,
    private readonly estado: Estado,
    private readonly opciones: OpcionesLista = { puedeQuitar: () => false, quitar: async () => {}, renombrar: async () => {} },
  ) {
    estado.alCambiar(() => this.actualizar());
  }

  /** Construye la lista. Se llama una vez, al cargar las rutas. */
  construir(): void {
    const rutas = this.estado.rutas;
    this.ids = rutas.map((r) => r.id).join(',');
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
        <div class="lista-rutas__acciones">
          <button type="button" class="lista-rutas__nombre-nuevo" tabindex="-1">Nombre</button>
          <button type="button" class="lista-rutas__quitar" tabindex="-1">Quitar</button>
        </div>
        <div class="lista-rutas__deslizable">
        <label class="lista-rutas__casilla">
          <input type="checkbox" />
          <span class="lista-rutas__color" aria-hidden="true"></span>
        </label>
        <button type="button" class="lista-rutas__ruta">
          <span class="lista-rutas__nombre"></span>
          <span class="lista-rutas__datos">${kilometros(e.distancia)} · ${desnivel(e.desnivelPositivo, e.desnivelNegativo)}</span>
          <span class="lista-rutas__lugar"></span>
          <span class="lista-rutas__etiquetas"></span>
        </button>
        </div>`;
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
      item.querySelector('.lista-rutas__ruta')!.addEventListener('click', (e) => {
        // Tras arrastrar, o con «Quitar» a la vista, tocar no abre la ficha.
        if (item.dataset.arrastrada || item.classList.contains('lista-rutas__fila--abierta')) {
          e.preventDefault();
          delete item.dataset.arrastrada;
          this.cerrarFila(item);
          return;
        }
        this.estado.seleccionar(ruta.id);
      });
      this.prepararDeslizar(item, ruta);
      this.casillas.set(ruta.id, casilla);
      lista.append(item);
    }

    this.contenedor.append(barra, lista);
    this.actualizar();
  }

  /** Arrastrar la fila a la izquierda enseña «Quitar» (solo el administrador). */
  private prepararDeslizar(item: HTMLElement, ruta: Ruta): void {
    const capa = item.querySelector<HTMLElement>('.lista-rutas__deslizable')!;
    const quitar = item.querySelector<HTMLButtonElement>('.lista-rutas__quitar')!;
    quitar.setAttribute('aria-label', `Quitar ${ruta.nombre}`);
    let inicioX = 0;
    let inicioY = 0;
    let base = 0;
    let arrastrando: 'no' | 'quizá' | 'sí' = 'no';

    item.addEventListener('pointerdown', (e) => {
      if (!this.opciones.puedeQuitar() || (e.target as HTMLElement).closest('.lista-rutas__acciones')) return;
      for (const otra of this.contenedor.querySelectorAll<HTMLElement>('.lista-rutas__fila--abierta')) {
        if (otra !== item) this.cerrarFila(otra);
      }
      inicioX = e.clientX;
      inicioY = e.clientY;
      base = item.classList.contains('lista-rutas__fila--abierta') ? -ANCHO_QUITAR : 0;
      arrastrando = 'quizá';
    });
    item.addEventListener('pointermove', (e) => {
      if (arrastrando === 'no') return;
      const dx = e.clientX - inicioX;
      const dy = e.clientY - inicioY;
      if (arrastrando === 'quizá') {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          arrastrando = 'no'; // es desplazar la lista hacia arriba o abajo
          return;
        }
        if (Math.abs(dx) < 10) return;
        arrastrando = 'sí';
        item.setPointerCapture(e.pointerId);
        item.classList.add('lista-rutas__fila--arrastrando');
      }
      const x = Math.max(-ANCHO_QUITAR - 24, Math.min(0, base + dx));
      capa.style.transform = `translateX(${x}px)`;
    });
    const soltar = (e: PointerEvent) => {
      if (arrastrando !== 'sí') {
        arrastrando = 'no';
        return;
      }
      arrastrando = 'no';
      item.dataset.arrastrada = '1';
      item.classList.remove('lista-rutas__fila--arrastrando');
      const x = base + (e.clientX - inicioX);
      if (x < -ANCHO_QUITAR / 2) this.abrirFila(item);
      else this.cerrarFila(item);
      // Si no llega un «click» detrás del arrastre, que no se quede la marca.
      setTimeout(() => delete item.dataset.arrastrada, 400);
    };
    item.addEventListener('pointerup', soltar);
    item.addEventListener('pointercancel', soltar);

    const renombrar = item.querySelector<HTMLButtonElement>('.lista-rutas__nombre-nuevo')!;
    renombrar.setAttribute('aria-label', `Cambiar el nombre de ${ruta.nombre}`);
    renombrar.addEventListener('click', async () => {
      const nuevo = prompt('Nuevo nombre de la ruta:', ruta.nombre)?.trim();
      this.cerrarFila(item);
      if (!nuevo || nuevo === ruta.nombre) return;
      try {
        await this.opciones.renombrar(ruta, nuevo);
      } catch (err) {
        alert((err as Error).message);
      }
    });

    quitar.addEventListener('click', async () => {
      if (!confirm(`¿Quitar «${ruta.nombre}» de la app? Dejará de verse para todos. Se puede recuperar en «Administrar el grupo».`)) {
        this.cerrarFila(item);
        return;
      }
      quitar.disabled = true;
      quitar.textContent = '…';
      try {
        await this.opciones.quitar(ruta);
      } catch (err) {
        alert((err as Error).message);
        quitar.disabled = false;
        quitar.textContent = 'Quitar';
        this.cerrarFila(item);
      }
    });
  }

  private abrirFila(item: HTMLElement): void {
    item.classList.add('lista-rutas__fila--abierta');
    item.querySelector<HTMLElement>('.lista-rutas__deslizable')!.style.transform = `translateX(${-ANCHO_QUITAR}px)`;
    for (const b of item.querySelectorAll<HTMLElement>('.lista-rutas__acciones button')) b.tabIndex = 0;
  }

  private cerrarFila(item: HTMLElement): void {
    item.classList.remove('lista-rutas__fila--abierta');
    item.querySelector<HTMLElement>('.lista-rutas__deslizable')!.style.transform = '';
    for (const b of item.querySelectorAll<HTMLElement>('.lista-rutas__acciones button')) b.tabIndex = -1;
  }

  private actualizar(): void {
    // Si el administrador ha quitado o recuperado rutas, se rehace la lista.
    if (this.estado.rutas.map((r) => r.id).join(',') !== this.ids && this.estado.rutas.length) {
      this.construir();
      return;
    }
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
