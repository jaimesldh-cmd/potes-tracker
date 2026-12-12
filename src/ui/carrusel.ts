import type { Estado } from '../estado';
import type { Ruta } from '../store/tipos';
import { desnivel, duracion, kilometros } from './formato';
import { pintarEtiquetas } from './lista-rutas';
import { textoSalidaLlegada } from './navegacion';

/**
 * Móvil: tarjetas de las rutas visibles abajo, sobre el mapa. Se pasan con el dedo;
 * la que queda en el centro se destaca en el mapa y al tocarla se abre su ficha.
 */
/** El aviso «No hay rutas a la vista» se ha cerrado con la ×: no vuelve a salir. */
const CLAVE_AVISO_CERRADO = 'potes-tracker:aviso-sin-rutas-cerrado';
/** Las tarjetas se han ocultado con «Ocultar»: el mapa enseña todas las rutas sin destacar ninguna. */
const CLAVE_PLEGADO = 'potes-tracker:tarjetas-ocultas';

export class Carrusel {
  private elemento: HTMLElement;
  private pista: HTMLElement;
  private ids = '';
  private enfocada: string | null = null;
  private espera: number | null = null;
  /** El desplazamiento lo ha hecho la app (no el dedo): no cambia la ruta destacada. */
  private moviendoYo = false;
  private plegado = leer(CLAVE_PLEGADO);
  private readonly ocultar: HTMLButtonElement;
  private readonly mostrar: HTMLButtonElement;

  constructor(
    private readonly estado: Estado,
    private readonly alEnfocar: (id: string) => void,
    private readonly alCambiarAlto: () => void,
    /** Al ocultar las tarjetas: ninguna ruta destacada y todas a la vista. */
    private readonly alOcultar: () => void = () => {},
  ) {
    this.elemento = document.createElement('section');
    this.elemento.className = 'carrusel';
    this.elemento.setAttribute('aria-label', 'Rutas');
    this.pista = document.createElement('ul');
    this.pista.className = 'carrusel__pista';
    this.ocultar = botonPequeno('carrusel__ocultar', 'Ocultar las tarjetas de rutas', '⌄');
    this.ocultar.addEventListener('click', () => this.plegar(true));
    this.mostrar = botonPequeno('carrusel__mostrar', 'Ver las tarjetas de rutas', 'Rutas ⌃');
    this.mostrar.addEventListener('click', () => this.plegar(false));
    this.elemento.append(this.ocultar, this.pista, this.mostrar);
    this.pintarPlegado();
    document.getElementById('app')!.append(this.elemento);

    this.pista.addEventListener('scroll', () => {
      if (this.espera !== null) clearTimeout(this.espera);
      this.espera = window.setTimeout(() => this.alPararse(), 120);
    });
    estado.alCambiar(() => this.actualizar());
    new ResizeObserver(() => this.alCambiarAlto()).observe(this.elemento);
  }

  /** Al tocar una ruta en el mapa: saca su tarjeta (aunque estuvieran ocultas) y la destaca. */
  ensenar(id: string): void {
    if (this.plegado) this.plegar(false);
    this.irA(id);
    this.alEnfocar(id);
  }

  /** Oculta o enseña las tarjetas. Se recuerda. */
  plegar(si: boolean): void {
    this.plegado = si;
    try {
      if (si) localStorage.setItem(CLAVE_PLEGADO, '1');
      else localStorage.removeItem(CLAVE_PLEGADO);
    } catch {
      // sin almacenamiento
    }
    this.pintarPlegado();
    if (si) {
      this.enfocada = null;
      this.marcar();
      this.alOcultar();
    }
    this.alCambiarAlto();
  }

  private pintarPlegado(): void {
    this.elemento.classList.toggle('carrusel--oculto', this.plegado);
    this.pista.hidden = this.plegado;
    this.ocultar.hidden = this.plegado;
    this.mostrar.hidden = !this.plegado;
  }

  /** Alto que tapa del mapa (0 si no se ve). */
  alto(): number {
    if (getComputedStyle(this.elemento).display === 'none' || this.elemento.hidden) return 0;
    return window.innerHeight - this.elemento.getBoundingClientRect().top;
  }

  /** Vuelve a pintar las tarjetas (p. ej. han cambiado las fuentes junto a las rutas). */
  rehacer(): void {
    this.ids = '';
    this.actualizar();
  }

  private actualizar(): void {
    const visibles = this.estado.rutas.filter((r) => this.estado.esVisible(r.id));
    const ids = visibles.map((r) => r.id).join(',');
    if (ids !== this.ids) {
      this.ids = ids;
      this.construir(visibles);
    }
    // Si se ha elegido una ruta (en el mapa o en la lista), su tarjeta pasa al centro.
    const sel = this.estado.seleccionada;
    if (sel && sel !== this.enfocada && !this.plegado) this.irA(sel);
  }

  private construir(rutas: Ruta[]): void {
    this.pista.replaceChildren();
    this.elemento.hidden = this.estado.rutas.length === 0;
    if (rutas.length === 0) {
      this.ocultar.hidden = this.mostrar.hidden = true;
      if (avisoCerrado()) {
        this.elemento.hidden = true;
        return;
      }
      const li = document.createElement('li');
      li.className = 'carrusel__tarjeta carrusel__tarjeta--vacia';
      const texto = document.createElement('span');
      texto.textContent = 'No hay rutas a la vista. Elige cuáles ver en el menú ☰.';
      const cerrar = document.createElement('button');
      cerrar.type = 'button';
      cerrar.className = 'carrusel__cerrar-aviso';
      cerrar.setAttribute('aria-label', 'Quitar este aviso');
      cerrar.textContent = '×';
      cerrar.addEventListener('click', () => {
        try {
          localStorage.setItem(CLAVE_AVISO_CERRADO, '1');
        } catch {
          // sin almacenamiento: se quita solo esta vez
        }
        this.elemento.hidden = true;
        this.alCambiarAlto();
      });
      li.append(texto, cerrar);
      this.pista.append(li);
      return;
    }
    this.pintarPlegado();
    for (const ruta of rutas) {
      const e = ruta.estadisticas;
      const li = document.createElement('li');
      li.className = 'carrusel__tarjeta';
      li.dataset.ruta = ruta.id;
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'carrusel__boton';
      boton.style.setProperty('--color-ruta', ruta.color);
      boton.innerHTML = `
        <span class="carrusel__nombre"></span>
        <span class="carrusel__lugares"></span>
        <span class="carrusel__datos"></span>
        <span class="carrusel__etiquetas"></span>`;
      boton.querySelector('.carrusel__nombre')!.textContent = ruta.nombre;
      const lugares = boton.querySelector<HTMLElement>('.carrusel__lugares')!;
      lugares.textContent = textoSalidaLlegada(ruta) ?? '';
      if (!lugares.textContent) lugares.remove();
      const datos = [kilometros(e.distancia), desnivel(e.desnivelPositivo, e.desnivelNegativo)];
      if (e.tiempoTotal !== null) datos.push(duracion(e.tiempoTotal));
      boton.querySelector('.carrusel__datos')!.textContent = datos.join(' · ');
      pintarEtiquetas(boton.querySelector<HTMLElement>('.carrusel__etiquetas')!, ruta);
      boton.addEventListener('click', () => this.estado.seleccionar(ruta.id));
      li.append(boton);
      this.pista.append(li);
    }
    this.enfocada = null;
  }

  /** La tarjeta más cerca del centro, tras deslizar con el dedo. */
  private alPararse(): void {
    if (this.moviendoYo) {
      this.moviendoYo = false;
      return;
    }
    const centro = this.pista.getBoundingClientRect().left + this.pista.clientWidth / 2;
    let mejor: HTMLElement | null = null;
    let distancia = Infinity;
    for (const t of this.pista.querySelectorAll<HTMLElement>('[data-ruta]')) {
      const r = t.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - centro);
      if (d < distancia) {
        distancia = d;
        mejor = t;
      }
    }
    const id = mejor?.dataset.ruta;
    if (id && id !== this.enfocada) {
      this.enfocada = id;
      this.marcar();
      this.alEnfocar(id);
    }
  }

  private irA(id: string): void {
    const t = this.pista.querySelector<HTMLElement>(`[data-ruta="${CSS.escape(id)}"]`);
    if (!t) return;
    this.enfocada = id;
    this.marcar();
    const destino = t.offsetLeft - (this.pista.clientWidth - t.offsetWidth) / 2;
    if (Math.abs(this.pista.scrollLeft - destino) > 2) {
      this.moviendoYo = true;
      this.pista.scrollTo({ left: destino, behavior: 'instant' as ScrollBehavior });
    }
  }

  private marcar(): void {
    for (const t of this.pista.querySelectorAll<HTMLElement>('[data-ruta]')) {
      t.classList.toggle('carrusel__tarjeta--activa', t.dataset.ruta === this.enfocada);
    }
  }
}

function leer(clave: string): boolean {
  try {
    return localStorage.getItem(clave) === '1';
  } catch {
    return false;
  }
}

function avisoCerrado(): boolean {
  return leer(CLAVE_AVISO_CERRADO);
}

function botonPequeno(clase: string, etiqueta: string, texto: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = clase;
  b.setAttribute('aria-label', etiqueta);
  b.textContent = texto;
  return b;
}
