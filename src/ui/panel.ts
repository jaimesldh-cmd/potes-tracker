import { NOMBRE_APP } from '../config';

/**
 * Armazón del panel: en móvil es una hoja inferior deslizable con tres alturas
 * (recogida, media y completa); en PC es un panel lateral fijo a la izquierda.
 * Las fases siguientes rellenan la lista de rutas y la ficha.
 */

export type AlturaPanel = 'recogido' | 'medio' | 'completo';

const ALTURAS: AlturaPanel[] = ['recogido', 'medio', 'completo'];
const CONSULTA_PC = '(min-width: 900px)';

export interface Panel {
  elemento: HTMLElement;
  seccionRutas: HTMLElement;
  /** «Qué ver en el mapa»: interruptores de las capas. */
  seccionVer: HTMLElement;
  /** «Mapa sin conexión»: descargas e instalar la app. */
  seccionSinConexion: HTMLElement;
  ficha: HTMLElement;
  /** Muestra la ficha (true) o la lista (false). */
  mostrarFicha(visible: boolean): void;
  altura(): AlturaPanel;
  /** Píxeles del mapa que tapa el panel (0 en PC). */
  tapaMapa(): number;
  fijarAltura(altura: AlturaPanel): void;
}

export function crearPanel(elemento: HTMLElement, alCambiarTamano: () => void): Panel {
  elemento.innerHTML = `
    <button class="panel__asa" type="button" aria-label="Mostrar u ocultar el panel">
      <span class="panel__asa-barra" aria-hidden="true"></span>
    </button>
    <header class="panel__cabecera">
      <img class="panel__logo" src="${import.meta.env.BASE_URL}favicon.svg" alt="" width="32" height="32" />
      <h1 class="panel__titulo">${NOMBRE_APP}</h1>
    </header>
    <div class="panel__contenido">
      <div data-vista="lista">
        <section class="seccion" aria-labelledby="titulo-rutas">
          <h2 class="seccion__titulo" id="titulo-rutas">Rutas</h2>
          <div class="seccion__cuerpo" data-seccion="rutas">
            <p class="seccion__vacia">Cargando rutas…</p>
          </div>
        </section>
        <section class="seccion" aria-labelledby="titulo-ver">
          <h2 class="seccion__titulo" id="titulo-ver">Qué ver en el mapa</h2>
          <div class="seccion__cuerpo" data-seccion="ver"></div>
        </section>
        <section class="seccion" aria-labelledby="titulo-sin-conexion">
          <h2 class="seccion__titulo" id="titulo-sin-conexion">Mapa sin conexión</h2>
          <div class="seccion__cuerpo" data-seccion="sin-conexion"></div>
        </section>
      </div>
      <article class="ficha" data-vista="ficha" hidden></article>
    </div>`;

  const asa = elemento.querySelector<HTMLButtonElement>('.panel__asa')!;
  const seccionRutas = elemento.querySelector<HTMLElement>('[data-seccion="rutas"]')!;
  const seccionVer = elemento.querySelector<HTMLElement>('[data-seccion="ver"]')!;
  const seccionSinConexion = elemento.querySelector<HTMLElement>('[data-seccion="sin-conexion"]')!;
  const lista = elemento.querySelector<HTMLElement>('[data-vista="lista"]')!;
  const ficha = elemento.querySelector<HTMLElement>('[data-vista="ficha"]')!;
  const contenido = elemento.querySelector<HTMLElement>('.panel__contenido')!;

  let altura: AlturaPanel = 'recogido';

  const fijarAltura = (nueva: AlturaPanel) => {
    altura = nueva;
    elemento.dataset.altura = nueva;
    asa.setAttribute('aria-expanded', String(nueva !== 'recogido'));
  };
  fijarAltura('recogido');

  // Tocar el asa alterna entre recogido y medio (o recoge si está completo).
  let arrastrado = false;
  asa.addEventListener('click', () => {
    if (arrastrado) return;
    fijarAltura(altura === 'recogido' ? 'medio' : 'recogido');
  });

  activarArrastre(elemento, asa, () => altura, fijarAltura, (v) => (arrastrado = v));

  // Avisar al mapa cuando cambia el diseño (móvil ↔ PC) para que recalcule su tamaño.
  const pc = window.matchMedia(CONSULTA_PC);
  pc.addEventListener('change', alCambiarTamano);

  const mostrarFicha = (visible: boolean) => {
    lista.hidden = visible;
    ficha.hidden = !visible;
    contenido.scrollTop = 0;
  };

  // Se mide con la altura a la que va el panel, no con la actual (puede estar animándose).
  const tapaMapa = () => {
    if (pc.matches) return 0;
    const sonda = document.createElement('div');
    sonda.style.cssText = `position:fixed;visibility:hidden;width:0;height:var(--panel-${altura})`;
    document.body.append(sonda);
    const alto = sonda.getBoundingClientRect().height;
    sonda.remove();
    const mapa = document.getElementById('mapa')!.getBoundingClientRect();
    return Math.max(0, alto - (window.innerHeight - mapa.bottom));
  };

  return { elemento, seccionRutas, seccionVer, seccionSinConexion, ficha, mostrarFicha, altura: () => altura, tapaMapa, fijarAltura };
}

/** Arrastrar el asa (o la cabecera) mueve la hoja y la suelta en la altura más cercana. */
function activarArrastre(
  panel: HTMLElement,
  asa: HTMLElement,
  alturaActual: () => AlturaPanel,
  fijarAltura: (a: AlturaPanel) => void,
  marcarArrastre: (v: boolean) => void,
): void {
  const cabecera = panel.querySelector<HTMLElement>('.panel__cabecera')!;
  let inicioY = 0;
  let inicioAlto = 0;
  let moviendo = false;

  // Mide cada altura con un elemento oculto: así se resuelven calc(), dvh y env().
  const sonda = document.createElement('div');
  sonda.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;top:0';
  document.body.append(sonda);
  const alturaEnPx = (a: AlturaPanel): number => {
    sonda.style.height = `var(--panel-${a})`;
    return sonda.getBoundingClientRect().height;
  };

  const empezar = (e: PointerEvent) => {
    if (window.matchMedia(CONSULTA_PC).matches) return;
    inicioY = e.clientY;
    inicioAlto = panel.getBoundingClientRect().height;
    moviendo = false;
    marcarArrastre(false);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const mover = (e: PointerEvent) => {
    if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
    const dy = inicioY - e.clientY;
    if (!moviendo && Math.abs(dy) < 6) return;
    moviendo = true;
    marcarArrastre(true);
    panel.classList.add('panel--arrastrando');
    const min = alturaEnPx('recogido');
    const max = alturaEnPx('completo');
    panel.style.height = `${Math.min(max, Math.max(min, inicioAlto + dy))}px`;
  };

  const soltar = (e: PointerEvent) => {
    const el = e.currentTarget as HTMLElement;
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    panel.classList.remove('panel--arrastrando');
    if (!moviendo) return;
    const alto = panel.getBoundingClientRect().height;
    panel.style.height = '';
    let mejor: AlturaPanel = alturaActual();
    let distancia = Infinity;
    for (const a of ALTURAS) {
      const d = Math.abs(alturaEnPx(a) - alto);
      if (d < distancia) {
        distancia = d;
        mejor = a;
      }
    }
    fijarAltura(mejor);
    // El click que sigue a un arrastre no debe alternar la altura.
    setTimeout(() => marcarArrastre(false), 0);
  };

  for (const el of [asa, cabecera]) {
    el.addEventListener('pointerdown', empezar);
    el.addEventListener('pointermove', mover);
    el.addEventListener('pointerup', soltar);
    el.addEventListener('pointercancel', soltar);
  }
}
