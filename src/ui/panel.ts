import { NOMBRE_APP } from '../config';

/**
 * Armazón del panel.
 * - En móvil es una pantalla completa que se abre por encima del mapa: desde el botón
 *   ☰ (menú: rutas, qué ver, mapa sin conexión) o al tocar una ruta (su ficha).
 *   El gesto o botón «atrás» del móvil la cierra.
 * - En PC es un panel lateral fijo a la izquierda, siempre a la vista.
 */

const CONSULTA_PC = '(min-width: 900px)';

export interface Panel {
  elemento: HTMLElement;
  seccionRutas: HTMLElement;
  /** «Qué ver en el mapa»: interruptores de las capas. */
  seccionVer: HTMLElement;
  /** «Mapa sin conexión»: descargas e instalar la app. */
  seccionSinConexion: HTMLElement;
  ficha: HTMLElement;
  /** Muestra la ficha (true) o la lista (false). En móvil, la ficha abre el panel. */
  mostrarFicha(visible: boolean): void;
  /** Móvil: abre el menú (la lista de rutas y los ajustes). */
  abrirMenu(): void;
  /** Móvil: cierra el panel y vuelve al mapa. */
  cerrar(): void;
  abierto(): boolean;
  esPc(): boolean;
  /** Cuando el usuario cierra el panel (×, «atrás»…) con la ficha abierta. */
  alCerrar(fn: () => void): void;
}

export function crearPanel(elemento: HTMLElement, alCambiarTamano: () => void): Panel {
  elemento.innerHTML = `
    <header class="panel__cabecera">
      <img class="panel__logo" src="${import.meta.env.BASE_URL}favicon.svg" alt="" width="32" height="32" />
      <h1 class="panel__titulo">${NOMBRE_APP}</h1>
      <button type="button" class="panel__cerrar" aria-label="Volver al mapa">×</button>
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

  const q = <T extends HTMLElement>(s: string) => elemento.querySelector<T>(s)!;
  const lista = q('[data-vista="lista"]');
  const ficha = q('[data-vista="ficha"]');
  const contenido = q('.panel__contenido');
  const pc = window.matchMedia(CONSULTA_PC);
  pc.addEventListener('change', () => {
    alCambiarTamano();
    pintar();
  });

  // Botón ☰ sobre el mapa (solo en móvil).
  const menu = document.createElement('button');
  menu.type = 'button';
  menu.className = 'boton-menu';
  menu.setAttribute('aria-label', 'Abrir el menú');
  menu.innerHTML =
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  document.getElementById('app')!.append(menu);

  let abierto = false;
  /** De dónde se abrió la ficha: al cerrarla se vuelve allí. */
  let fichaDesdeMenu = false;
  const oyentes: (() => void)[] = [];

  const pintar = () => {
    elemento.classList.toggle('panel--abierto', abierto);
    document.body.classList.toggle('panel-abierto', abierto);
    menu.setAttribute('aria-expanded', String(abierto));
    elemento.toggleAttribute('inert', !abierto && !pc.matches);
  };

  const abrir = () => {
    if (pc.matches || abierto) return;
    abierto = true;
    // Una entrada en el historial, para que «atrás» cierre el panel y no salga de la app.
    history.pushState({ potesPanel: true }, '');
    pintar();
  };

  const cerrar = () => {
    if (!abierto) return;
    abierto = false;
    pintar();
    if ((history.state as { potesPanel?: boolean } | null)?.potesPanel) history.back();
  };

  /** Cierre pedido por el usuario: avisa (para deseleccionar la ruta). */
  const cerrarUsuario = () => {
    const conFicha = !ficha.hidden;
    cerrar();
    if (conFicha) for (const fn of oyentes) fn();
  };

  window.addEventListener('popstate', () => {
    if (!abierto) return;
    const conFicha = !ficha.hidden;
    abierto = false;
    pintar();
    if (conFicha) for (const fn of oyentes) fn();
  });

  menu.addEventListener('click', () => {
    fichaDesdeMenu = false;
    mostrarVista(false);
    abrir();
  });
  q('.panel__cerrar').addEventListener('click', cerrarUsuario);

  const mostrarVista = (conFicha: boolean) => {
    lista.hidden = conFicha;
    ficha.hidden = !conFicha;
    elemento.classList.toggle('panel--ficha', conFicha);
    contenido.scrollTop = 0;
  };

  const mostrarFicha = (visible: boolean) => {
    if (visible) {
      if (ficha.hidden) fichaDesdeMenu = abierto && !lista.hidden;
      mostrarVista(true);
      abrir();
    } else {
      mostrarVista(false);
      // Si la ficha se abrió desde el mapa, al cerrarla se vuelve al mapa.
      if (!fichaDesdeMenu) cerrar();
    }
  };

  pintar();

  return {
    elemento,
    seccionRutas: q('[data-seccion="rutas"]'),
    seccionVer: q('[data-seccion="ver"]'),
    seccionSinConexion: q('[data-seccion="sin-conexion"]'),
    ficha,
    mostrarFicha,
    abrirMenu: () => menu.click(),
    cerrar,
    abierto: () => abierto,
    esPc: () => pc.matches,
    alCerrar: (fn) => oyentes.push(fn),
  };
}
