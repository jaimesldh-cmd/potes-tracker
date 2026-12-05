import type L from 'leaflet';
import type { CapaBase } from '../map/capas-base';
import {
  MAPAS_DESCARGABLES,
  ZOOM_DESCARGA,
  borrar,
  descargados,
  descargar,
  ocupado,
  teselasZona,
  type MapaDescargable,
} from '../offline/descarga';
import { mostrarAviso } from './avisos';
import { fecha, numero } from './formato';

/**
 * «Mapa sin conexión» en el panel: descargar el mapa de Picos (con cálculo previo,
 * barra de progreso y cancelar), borrarlo, cuánto ocupa e instalar la app.
 * También la marca «Sin conexión» sobre el mapa.
 */

interface EventoInstalar extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const mb = (bytes: number) => `${numero(bytes / 1024 / 1024, bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

export function construirSinConexion(contenedor: HTMLElement, mapa: L.Map, capas: CapaBase[]): void {
  const total = teselasZona().length;
  contenedor.innerHTML = `
    <p class="seccion__texto">En gran parte de Picos no hay cobertura. Descarga el mapa de la zona antes de salir, mejor con wifi. Las rutas, los pueblos y las fuentes ya van dentro de la app.</p>
    <ul class="descargas"></ul>
    <p class="seccion__texto seccion__texto--suave" data-ocupa></p>
    <div class="instalar" hidden>
      <button type="button" class="boton boton--principal" data-accion="instalar">Instalar la app</button>
    </div>
    <p class="seccion__texto seccion__texto--suave" data-ios hidden>En iPhone, instala la app para que el mapa descargado no se borre: botón Compartir → «Añadir a pantalla de inicio».</p>`;

  const ul = contenedor.querySelector('.descargas')!;
  const plantilla = (m: MapaDescargable) =>
    (capas.find((c) => c.id === m.id)!.capa as L.TileLayer & { _url: string })._url;

  for (const m of MAPAS_DESCARGABLES) {
    const li = document.createElement('li');
    li.className = 'descarga';
    li.dataset.mapa = m.id;
    li.innerHTML = `
      <div class="descarga__texto">
        <strong class="descarga__nombre"></strong>
        <span class="descarga__estado"></span>
      </div>
      <progress class="descarga__barra" max="${total}" value="0" hidden></progress>
      <div class="descarga__botones">
        <button type="button" class="boton boton--pequeno" data-accion="descargar">Descargar</button>
        <button type="button" class="boton boton--pequeno" data-accion="cancelar" hidden>Cancelar</button>
        <button type="button" class="boton boton--pequeno boton--peligro" data-accion="borrar" hidden>Borrar</button>
      </div>`;
    li.querySelector('.descarga__nombre')!.textContent = m.nombre;
    ul.append(li);

    const estado = li.querySelector<HTMLElement>('.descarga__estado')!;
    const barra = li.querySelector<HTMLProgressElement>('.descarga__barra')!;
    const bDescargar = li.querySelector<HTMLButtonElement>('[data-accion="descargar"]')!;
    const bCancelar = li.querySelector<HTMLButtonElement>('[data-accion="cancelar"]')!;
    const bBorrar = li.querySelector<HTMLButtonElement>('[data-accion="borrar"]')!;
    bDescargar.setAttribute('aria-label', `Descargar ${m.nombre}`);
    bBorrar.setAttribute('aria-label', `Borrar ${m.nombre}`);
    barra.setAttribute('aria-label', `Descargando ${m.nombre}`);
    let control: AbortController | null = null;

    const pintar = () => {
      const info = descargados()[m.id];
      const bajando = control !== null;
      bDescargar.hidden = bajando;
      bCancelar.hidden = !bajando;
      bBorrar.hidden = bajando || !info;
      barra.hidden = !bajando;
      if (bajando) return;
      if (info) {
        const incompleto = info.fallidas > 0 ? ` · faltan ${numero(info.fallidas)} trozos` : '';
        estado.textContent = `Descargado el ${fecha(info.fecha)} · ${mb(info.bytes)}${incompleto}`;
        bDescargar.textContent = info.fallidas > 0 ? 'Completar' : 'Actualizar';
      } else {
        estado.textContent = `Zoom ${ZOOM_DESCARGA.min} a ${ZOOM_DESCARGA.max} · unos ${mb(total * m.kbPorTesela * 1024)}`;
        bDescargar.textContent = 'Descargar';
      }
    };

    bDescargar.addEventListener('click', async () => {
      if (!navigator.onLine) {
        mostrarAviso('Sin conexión: para descargar el mapa hace falta internet.');
        return;
      }
      control = new AbortController();
      pintar();
      estado.textContent = 'Empezando…';
      try {
        const info = await descargar(
          m.id,
          plantilla(m),
          (p) => {
            barra.value = p.hechas;
            estado.textContent = `${numero(Math.floor((p.hechas / p.total) * 100))} % · ${mb(p.bytes)}`;
          },
          control.signal,
        );
        if (!control.signal.aborted) {
          mostrarAviso(
            info.fallidas > 0
              ? `Mapa descargado, pero faltan ${numero(info.fallidas)} trozos. Pulsa «Completar» con mejor conexión.`
              : `Mapa descargado: ${m.nombre}, ${mb(info.bytes)}.`,
          );
        }
      } catch {
        mostrarAviso('No se ha podido descargar el mapa. Prueba otra vez con mejor conexión.');
      }
      control = null;
      pintar();
      void pintarOcupa();
    });
    bCancelar.addEventListener('click', () => {
      control?.abort();
      mostrarAviso('Descarga cancelada. Lo ya bajado se queda guardado.');
    });
    bBorrar.addEventListener('click', async () => {
      bBorrar.disabled = true;
      await borrar(m.id, plantilla(m));
      bBorrar.disabled = false;
      pintar();
      void pintarOcupa();
    });
    pintar();
  }

  const ocupa = contenedor.querySelector<HTMLElement>('[data-ocupa]')!;
  const pintarOcupa = async () => {
    const bytes = await ocupado();
    ocupa.textContent = bytes === null || bytes < 1024 * 1024 ? '' : `La app ocupa ${mb(bytes)} en este dispositivo.`;
  };
  void pintarOcupa();

  // Instalar: Android y PC con el aviso del navegador; iPhone, explicándolo.
  const instalar = contenedor.querySelector<HTMLElement>('.instalar')!;
  let aviso: EventoInstalar | null = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    aviso = e as EventoInstalar;
    instalar.hidden = false;
  });
  window.addEventListener('appinstalled', () => (instalar.hidden = true));
  instalar.querySelector('button')!.addEventListener('click', async () => {
    if (!aviso) return;
    await aviso.prompt();
    await aviso.userChoice;
    aviso = null;
    instalar.hidden = true;
  });
  const instalada = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  contenedor.querySelector<HTMLElement>('[data-ios]')!.hidden = !ios || !!instalada;

  vigilarConexion(mapa, capas);
}

/**
 * Sin conexión: aviso en la cabecera y, en los mapas descargables, no pedir teselas más
 * allá del zoom descargado (se amplían las de zoom 15 en lugar de salir en blanco).
 */
function vigilarConexion(mapa: L.Map, capas: CapaBase[]): void {
  // Sobre el mapa, para que se vea siempre (en móvil, junto al botón ☰).
  const marca = document.createElement('span');
  marca.className = 'sin-conexion';
  marca.textContent = 'Sin conexión';
  marca.setAttribute('role', 'status');
  document.getElementById('app')!.append(marca);

  const descargables = capas.filter((c) => MAPAS_DESCARGABLES.some((m) => m.id === c.id));
  const original = new Map(descargables.map((c) => [c, c.capa.options.maxNativeZoom]));
  const actualizar = () => {
    const sin = !navigator.onLine;
    marca.hidden = !sin;
    document.body.classList.toggle('sin-conexion-activa', sin);
    for (const c of descargables) {
      const hay = !!descargados()[c.id as MapaDescargable['id']];
      c.capa.options.maxNativeZoom = sin && hay ? ZOOM_DESCARGA.max : original.get(c);
      if (mapa.hasLayer(c.capa)) c.capa.redraw();
    }
  };
  window.addEventListener('online', actualizar);
  window.addEventListener('offline', () => {
    actualizar();
    mostrarAviso('Sin conexión: se usa lo guardado en el móvil.');
  });
  actualizar();
}
