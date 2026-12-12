import { NOMBRE_APP } from '../config';

/**
 * Armazón del panel.
 * - En móvil se abre por encima del mapa: desde el botón ☰ como un cajón que entra por
 *   la izquierda (menú: rutas, tipo de mapa, qué ver, mapa sin conexión, cada uno plegable) o, al
 *   tocar una ruta, su ficha a pantalla completa desde abajo.
 *   El gesto o botón «atrás» del móvil lo cierra.
 * - En PC es un panel lateral fijo a la izquierda, siempre a la vista.
 */

const CONSULTA_PC = '(min-width: 900px)';
const CLAVE_SECCIONES = 'potes-tracker:secciones';
/** Abiertas la primera vez: solo las rutas. */
const SECCIONES_POR_DEFECTO: Record<string, boolean> = { rutas: true, cuenta: false, mapa: false, ver: false, 'sin-conexion': false };

export interface Panel {
  elemento: HTMLElement;
  seccionRutas: HTMLElement;
  /** «Mi cuenta»: entrar en el grupo para las fotos. */
  seccionCuenta: HTMLElement;
  /** Móvil: abre el menú con un apartado desplegado (en PC, lo despliega). */
  abrirApartado(id: string): void;
  /** «Tipo de mapa»: satélite, topográfico… */
  seccionMapa: HTMLElement;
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
  /**
   * Móvil: cierra el panel dejando su entrada del historial a otra vista sobre el mapa
   * (el perfil sobre el mapa), para que el «atrás» del móvil la cierre a ella.
   */
  cederHistoria(estado: object): void;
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
      <button type="button" class="panel__plegar" aria-label="Ocultar el panel" title="Ocultar el panel">«</button>
    </header>
    <div class="panel__contenido">
      <div data-vista="lista">
        ${seccion('rutas', 'Rutas')}
        ${seccion('cuenta', 'Mi cuenta y fotos')}
        ${seccion('mapa', 'Tipo de mapa')}
        ${seccion('ver', 'Qué ver en el mapa')}
        ${seccion('sin-conexion', 'Mapa sin conexión')}
        <p class="panel__version">Versión ${__VERSION__}</p>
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

  q('[data-seccion="rutas"]').innerHTML = '<p class="seccion__vacia">Cargando rutas…</p>';

  // Cada apartado se abre y se cierra, y se recuerda cómo se dejó.
  const guardadas = leerSecciones();
  for (const d of elemento.querySelectorAll<HTMLDetailsElement>('details[data-plegable]')) {
    const id = d.dataset.plegable!;
    d.open = guardadas[id] ?? SECCIONES_POR_DEFECTO[id] ?? false;
    d.addEventListener('toggle', () => guardarSeccion(id, d.open));
  }

  // Fondo oscuro detrás del cajón del menú: tocarlo lo cierra.
  const velo = document.createElement('div');
  velo.className = 'velo';
  document.getElementById('app')!.append(velo);

  // Botón ☰ sobre el mapa (solo en móvil).
  const menu = document.createElement('button');
  menu.type = 'button';
  menu.className = 'boton-menu';
  menu.setAttribute('aria-label', 'Abrir el menú');
  menu.innerHTML =
    '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  document.getElementById('app')!.append(menu);

  let abierto = false;
  /** PC: el panel de la izquierda se puede ocultar para ver el mapa entero (pedido el 12 dic 2026). */
  let ocultoPc = leerOcultoPc();
  const pintarPc = () => {
    document.body.classList.toggle('panel-pc-oculto', ocultoPc);
    alCambiarTamano();
  };
  const ocultarPc = (si: boolean) => {
    if (ocultoPc === si) return;
    ocultoPc = si;
    try {
      if (si) localStorage.setItem(CLAVE_OCULTO_PC, '1');
      else localStorage.removeItem(CLAVE_OCULTO_PC);
    } catch {
      // sin almacenamiento
    }
    pintarPc();
  };
  pintarPc();
  q('.panel__plegar').addEventListener('click', () => ocultarPc(true));

  /** De dónde se abrió la ficha: al cerrarla se vuelve allí. */
  let fichaDesdeMenu = false;
  const oyentes: (() => void)[] = [];

  const pintar = () => {
    elemento.classList.toggle('panel--abierto', abierto);
    document.body.classList.toggle('panel-abierto', abierto);
    menu.setAttribute('aria-expanded', String(abierto));
    elemento.toggleAttribute('inert', !abierto && !pc.matches);
  };

  const abrir = (modo: 'menu' | 'ficha') => {
    if (pc.matches) return;
    elemento.classList.toggle('panel--menu', modo === 'menu');
    document.body.classList.toggle('menu-abierto', modo === 'menu');
    if (abierto) return;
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

  const cederHistoria = (nuevo: object) => {
    if (abierto && (history.state as { potesPanel?: boolean } | null)?.potesPanel) {
      abierto = false;
      pintar();
      history.replaceState(nuevo, '');
    } else {
      cerrar();
      history.pushState(nuevo, '');
    }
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
    if (pc.matches) ocultarPc(false);
    else abrir('menu');
  });
  q('.panel__cerrar').addEventListener('click', cerrarUsuario);
  velo.addEventListener('click', cerrarUsuario);

  const mostrarVista = (conFicha: boolean) => {
    lista.hidden = conFicha;
    ficha.hidden = !conFicha;
    elemento.classList.toggle('panel--ficha', conFicha);
    contenido.scrollTop = 0;
  };

  const mostrarFicha = (visible: boolean) => {
    if (visible) {
      if (pc.matches) ocultarPc(false);
      if (ficha.hidden) fichaDesdeMenu = abierto && !lista.hidden;
      mostrarVista(true);
      abrir('ficha');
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
    seccionCuenta: q('[data-seccion="cuenta"]'),
    abrirApartado: (id) => {
      const d = elemento.querySelector<HTMLDetailsElement>(`details[data-plegable="${id}"]`);
      if (!pc.matches) {
        fichaDesdeMenu = false;
        mostrarVista(false);
        abrir('menu');
      } else {
        mostrarVista(false);
        ocultarPc(false);
      }
      if (d) {
        d.open = true;
        d.scrollIntoView({ block: 'start' });
      }
    },
    seccionMapa: q('[data-seccion="mapa"]'),
    seccionVer: q('[data-seccion="ver"]'),
    seccionSinConexion: q('[data-seccion="sin-conexion"]'),
    ficha,
    mostrarFicha,
    abrirMenu: () => menu.click(),
    cerrar,
    cederHistoria,
    abierto: () => abierto,
    esPc: () => pc.matches,
    alCerrar: (fn) => oyentes.push(fn),
  };
}

function seccion(id: string, titulo: string): string {
  return `
        <details class="seccion" data-plegable="${id}">
          <summary class="seccion__titulo"><h2 class="seccion__h2">${titulo}</h2></summary>
          <div class="seccion__cuerpo" data-seccion="${id}"></div>
        </details>`;
}

function leerSecciones(): Record<string, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_SECCIONES) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function guardarSeccion(id: string, abierta: boolean): void {
  try {
    localStorage.setItem(CLAVE_SECCIONES, JSON.stringify({ ...leerSecciones(), [id]: abierta }));
  } catch {
    // sin almacenamiento
  }
}

const CLAVE_OCULTO_PC = 'potes-tracker:panel-pc-oculto';

function leerOcultoPc(): boolean {
  try {
    return localStorage.getItem(CLAVE_OCULTO_PC) === '1';
  } catch {
    return false;
  }
}
