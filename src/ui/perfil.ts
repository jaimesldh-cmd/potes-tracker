import type { Ruta } from '../store/tipos';
import { numero } from './formato';
import { enKm, pasoEje, puntosPerfil, type PuntoPerfil } from './perfil-datos';

/**
 * Perfil de altitud (altitud frente a km) en SVG, sin librerías.
 * Al recorrerlo con el dedo o el ratón muestra el km y la altitud, y avisa con la
 * posición para mover un punto sobre la ruta en el mapa.
 */

const ALTO = 150;

/** Sitio marcado sobre el perfil (fuente, refugio…). */
export interface MarcaPerfil {
  km: number;
  color: string;
  titulo: string;
}
const M = { izq: 46, der: 10, arr: 12, aba: 24 };
const SVG = 'http://www.w3.org/2000/svg';

export class Perfil {
  private puntos: PuntoPerfil[] = [];
  private marcas: MarcaPerfil[] = [];
  private ruta: Ruta | null = null;
  private ancho = 0;
  private svg: SVGSVGElement | null = null;
  private cursor: SVGGElement | null = null;
  private kmCursor: number | null = null;
  /** Con la ruta iniciada: dónde estás (km), para marcarlo en la gráfica. */
  private kmYo: number | null = null;
  private observador: ResizeObserver;

  constructor(
    private readonly contenedor: HTMLElement,
    private readonly alMoverCursor: (posicion: [number, number] | null) => void,
    /** El cursor se queda donde se dejó aunque el ratón salga (para elegir un sitio). */
    private readonly cursorFijo = false,
  ) {
    this.observador = new ResizeObserver(() => {
      const ancho = Math.floor(this.contenedor.clientWidth);
      if (ancho > 0 && ancho !== this.ancho) this.dibujar();
    });
    this.observador.observe(contenedor);
  }

  mostrar(ruta: Ruta, marcas: MarcaPerfil[] = []): void {
    const misma = this.ruta?.id === ruta.id;
    this.ruta = ruta;
    this.marcas = marcas;
    this.puntos = puntosPerfil(ruta);
    if (misma) {
      this.dibujar();
      return;
    }
    this.kmCursor = null;
    this.kmYo = null;
    this.alMoverCursor(null);
    this.dibujar();
  }

  /** km donde está el cursor (null si no hay). */
  get kmElegido(): number | null {
    return this.kmCursor;
  }

  /** Marca en la gráfica dónde estás («Estás aquí»); null lo quita. */
  fijarPosicion(km: number | null): void {
    if (km === this.kmYo) return;
    this.kmYo = km;
    this.dibujar();
  }

  private dibujar(): void {
    this.contenedor.replaceChildren();
    this.svg = null;
    const ruta = this.ruta;
    const puntos = this.puntos;
    this.ancho = Math.floor(this.contenedor.clientWidth);
    if (!ruta || puntos.length < 2 || this.ancho === 0) return;

    const ancho = this.ancho;
    const kmMax = puntos[puntos.length - 1].km;
    const eles = puntos.map((p) => p.ele);
    const pasoY = pasoEje(Math.max(...eles) - Math.min(...eles), 4, [25, 50, 100, 200, 250, 500, 1000]);
    const yMin = Math.floor(Math.min(...eles) / pasoY) * pasoY;
    const yMax = Math.max(yMin + pasoY, Math.ceil(Math.max(...eles) / pasoY) * pasoY);
    const pasoX = pasoEje(kmMax, Math.max(2, Math.floor((ancho - M.izq) / 60)), [0.5, 1, 2, 5, 10, 20]);

    const x = (km: number) => M.izq + (km / kmMax) * (ancho - M.izq - M.der);
    const y = (ele: number) => M.arr + (1 - (ele - yMin) / (yMax - yMin)) * (ALTO - M.arr - M.aba);
    const base = y(yMin);

    const svg = el<SVGSVGElement>('svg', {
      class: 'perfil__svg',
      width: ancho,
      height: ALTO,
      viewBox: `0 0 ${ancho} ${ALTO}`,
      role: 'img',
      'aria-label': `Perfil de altitud: de ${numero(Math.min(...eles))} a ${numero(Math.max(...eles))} m en ${numero(kmMax, 1)} km`,
    });

    // Rejilla y etiquetas.
    for (let v = yMin; v <= yMax + 0.001; v += pasoY) {
      svg.append(el('line', { class: 'perfil__rejilla', x1: M.izq, x2: ancho - M.der, y1: y(v), y2: y(v) }));
      svg.append(texto(`${numero(v)} m`, M.izq - 6, y(v) + 4, 'perfil__eje perfil__eje--y'));
    }
    for (let k = 0; k <= kmMax + 0.001; k += pasoX) {
      // Sin pisar la etiqueta «km» del final.
      if (x(k) > ancho - M.der - 30) continue;
      svg.append(texto(`${numero(k, pasoX < 1 ? 1 : 0)}`, x(k), ALTO - 6, 'perfil__eje perfil__eje--x'));
    }
    svg.append(texto('km', ancho - M.der, ALTO - 6, 'perfil__eje perfil__eje--km'));

    // Área y línea, tramo a tramo (sin unir los saltos).
    const tramos = new Map<number, PuntoPerfil[]>();
    for (const p of puntos) (tramos.get(p.tramo) ?? tramos.set(p.tramo, []).get(p.tramo)!).push(p);
    for (const tramo of tramos.values()) {
      const linea = tramo.map((p, i) => `${i ? 'L' : 'M'}${x(p.km).toFixed(1)},${y(p.ele).toFixed(1)}`).join('');
      const area = `${linea}L${x(tramo[tramo.length - 1].km).toFixed(1)},${base}L${x(tramo[0].km).toFixed(1)},${base}Z`;
      svg.append(el('path', { d: area, fill: ruta.color, 'fill-opacity': 0.22, stroke: 'none' }));
      svg.append(el('path', { d: linea, fill: 'none', stroke: ruta.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    }

    // Fuentes y refugios sobre la línea del perfil.
    for (const m of this.marcas) {
      const p = enKm(puntos, m.km);
      const marca = el('circle', { class: 'perfil__marca', cx: x(p.km), cy: y(p.ele), r: 4.5, fill: m.color });
      const t = el('title', {});
      t.textContent = `${m.titulo} · km ${numero(m.km, 1)}`;
      marca.append(t);
      svg.append(marca);
    }

    // Dónde estás, con la ruta iniciada.
    if (this.kmYo !== null) {
      const p = enKm(puntos, this.kmYo);
      const yo = el<SVGGElement>('g', { class: 'perfil__yo' });
      yo.append(
        el('line', { class: 'perfil__yo-linea', x1: x(p.km), x2: x(p.km), y1: M.arr, y2: base }),
        el('circle', { class: 'perfil__yo-punto', cx: x(p.km), cy: y(p.ele), r: 6.5 }),
      );
      const t = el('title', {});
      t.textContent = `Estás aquí · km ${numero(p.km, 1)} · ${numero(p.ele)} m`;
      yo.append(t);
      svg.append(yo);
    }

    // Cursor.
    const cursor = el<SVGGElement>('g', { class: 'perfil__cursor', visibility: 'hidden' });
    cursor.append(
      el('line', { class: 'perfil__cursor-linea', y1: M.arr, y2: base }),
      el('circle', { class: 'perfil__cursor-punto', r: 4.5 }),
      el('rect', { class: 'perfil__cursor-fondo', rx: 4, height: 20 }),
      texto('', 0, 0, 'perfil__cursor-texto'),
    );
    svg.append(cursor);

    // Zona sensible: toda el área del gráfico.
    const zona = el('rect', {
      class: 'perfil__zona',
      x: M.izq,
      y: 0,
      width: ancho - M.izq - M.der,
      height: ALTO,
      fill: 'transparent',
      tabindex: 0,
      'aria-label': 'Recorrer el perfil (flechas izquierda y derecha)',
    });
    const kmDeEvento = (e: PointerEvent) => {
      const r = svg.getBoundingClientRect();
      return Math.min(kmMax, Math.max(0, ((e.clientX - r.left - M.izq) / (ancho - M.izq - M.der)) * kmMax));
    };
    zona.addEventListener('pointerdown', (e) => this.ponerCursor(kmDeEvento(e as PointerEvent), x, y));
    zona.addEventListener('pointermove', (e) => this.ponerCursor(kmDeEvento(e as PointerEvent), x, y));
    zona.addEventListener('pointerleave', (e) => {
      // Con ratón, el cursor se va al salir; con el dedo se queda donde se soltó.
      if ((e as PointerEvent).pointerType === 'mouse' && !this.cursorFijo) this.quitarCursor();
    });
    zona.addEventListener('keydown', (e) => {
      const ev = e as KeyboardEvent;
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      const paso = kmMax / 50;
      const actual = this.kmCursor ?? (ev.key === 'ArrowRight' ? -paso : kmMax + paso);
      this.ponerCursor(Math.min(kmMax, Math.max(0, actual + (ev.key === 'ArrowRight' ? paso : -paso))), x, y);
    });
    zona.addEventListener('blur', () => {
      if (!this.cursorFijo) this.quitarCursor();
    });
    svg.append(zona);

    this.svg = svg;
    this.cursor = cursor;
    this.contenedor.append(svg);
    if (this.kmCursor !== null) this.ponerCursor(this.kmCursor, x, y);
  }

  private ponerCursor(km: number, x: (km: number) => number, y: (ele: number) => number): void {
    if (!this.svg || !this.cursor) return;
    this.kmCursor = km;
    const p = enKm(this.puntos, km);
    const cx = x(p.km);
    const cy = y(p.ele);

    const [linea, punto, fondo, etiqueta] = Array.from(this.cursor.children) as SVGElement[];
    poner(linea, { x1: cx, x2: cx });
    poner(punto, { cx, cy });
    etiqueta.textContent = `km ${numero(p.km, 1)} · ${numero(p.ele)} m`;
    this.cursor.setAttribute('visibility', 'visible');

    // La etiqueta, arriba y sin salirse por los lados.
    const anchoTexto = (etiqueta as SVGTextElement).getComputedTextLength() + 12;
    const izq = Math.min(this.ancho - M.der - anchoTexto, Math.max(M.izq, cx - anchoTexto / 2));
    poner(fondo, { x: izq, y: 0, width: anchoTexto });
    poner(etiqueta, { x: izq + anchoTexto / 2, y: 14 });

    this.alMoverCursor([p.lat, p.lon]);
  }

  private quitarCursor(): void {
    this.kmCursor = null;
    this.cursor?.setAttribute('visibility', 'hidden');
    this.alMoverCursor(null);
  }
}

function el<T extends SVGElement = SVGElement>(nombre: string, atributos: Record<string, string | number>): T {
  const e = document.createElementNS(SVG, nombre) as T;
  poner(e, atributos);
  return e;
}

function poner(e: Element, atributos: Record<string, string | number>): void {
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
}

function texto(contenido: string, x: number, y: number, clase: string): SVGElement {
  const t = el('text', { x, y, class: clase });
  t.textContent = contenido;
  return t;
}
