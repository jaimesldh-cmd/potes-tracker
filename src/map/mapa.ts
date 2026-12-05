import L from 'leaflet';
import { HOTEL, ZOOM_INICIAL, ZOOM_MAXIMO } from '../config';
import { mostrarAviso } from '../ui/avisos';
import { CAPA_POR_DEFECTO, crearCapasBase, type CapaBase } from './capas-base';
import { anadirHotel } from './hotel';

const CLAVE_CAPA = 'potes-tracker:capa-base';

export interface MapaApp {
  mapa: L.Map;
  capas: CapaBase[];
  control: L.Control.Layers;
}

export function crearMapa(contenedor: HTMLElement): MapaApp {
  const mapa = L.map(contenedor, {
    center: [HOTEL.lat, HOTEL.lon],
    zoom: ZOOM_INICIAL,
    maxZoom: ZOOM_MAXIMO,
    zoomControl: false,
    attributionControl: false,
  });

  L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  const creditos = L.control
    .attribution({ prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' })
    .addTo(mapa);
  plegarCreditos(mapa, creditos.getContainer()!);
  L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(mapa);

  const capas = crearCapasBase();
  const guardada = leerCapaGuardada();
  const inicial =
    capas.find((c) => c.id === guardada) ?? capas.find((c) => c.id === CAPA_POR_DEFECTO) ?? capas[0];

  for (const c of capas) vigilarErrores(c);
  inicial.capa.addTo(mapa);

  const selector: Record<string, L.Layer> = {};
  for (const c of capas) selector[c.nombre] = c.capa;
  const control = L.control.layers(selector, undefined, { position: 'topright' }).addTo(mapa);
  const boton = control.getContainer()?.querySelector<HTMLElement>('.leaflet-control-layers-toggle');
  if (boton) {
    boton.title = 'Mapas';
    boton.setAttribute('aria-label', 'Cambiar de mapa');
  }

  mapa.on('baselayerchange', (e: L.LayersControlEvent) => {
    const elegida = capas.find((c) => c.capa === e.layer);
    if (elegida) guardarCapa(elegida.id);
  });

  anadirHotel(mapa);

  return { mapa, capas, control };
}

/**
 * Avisa con discreción si una capa no carga: cuando termina una tanda de teselas
 * y han fallado muchas, o todas. Un fallo suelto no molesta al usuario.
 */
function vigilarErrores({ nombre, capa }: CapaBase): void {
  let errores = 0;
  let cargadas = 0;

  capa.on('loading', () => {
    errores = 0;
    cargadas = 0;
  });
  capa.on('tileload', () => cargadas++);
  capa.on('tileerror', () => errores++);
  capa.on('load', () => {
    const total = errores + cargadas;
    if (errores > 0 && (cargadas === 0 || errores / total >= 0.3)) {
      const sinRed = !navigator.onLine;
      mostrarAviso(
        sinRed
          ? `Sin conexión: el mapa «${nombre}» no se puede cargar.`
          : `El mapa «${nombre}» no está cargando bien. Prueba otro en el selector de capas.`,
      );
    }
  });
}

function leerCapaGuardada(): string | null {
  try {
    return localStorage.getItem(CLAVE_CAPA);
  } catch {
    return null;
  }
}

function guardarCapa(id: string): void {
  try {
    localStorage.setItem(CLAVE_CAPA, id);
  } catch {
    // Sin almacenamiento (modo privado): no pasa nada.
  }
}

/**
 * Créditos de los mapas (obligatorios por las licencias del IGN y de OpenStreetMap) en
 * un botón «ⓘ». Al abrir la app se ven unos segundos y se pliegan solos o al mover el
 * mapa; tocando el botón se vuelven a ver.
 */
function plegarCreditos(mapa: L.Map, contenedor: HTMLElement): void {
  contenedor.classList.add('creditos');
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'creditos__boton';
  boton.textContent = 'i';
  contenedor.prepend(boton);
  // Leaflet reescribe el contenido al cambiar de mapa: se vuelve a poner el botón.
  new MutationObserver(() => {
    if (contenedor.firstChild !== boton) contenedor.prepend(boton);
  }).observe(contenedor, { childList: true });
  const fijar = (plegado: boolean) => {
    contenedor.classList.toggle('creditos--plegado', plegado);
    boton.setAttribute('aria-expanded', String(!plegado));
    boton.setAttribute('aria-label', plegado ? 'Ver créditos del mapa' : 'Ocultar créditos del mapa');
  };
  fijar(false);
  L.DomEvent.disableClickPropagation(contenedor);
  boton.addEventListener('click', () => fijar(!contenedor.classList.contains('creditos--plegado')));
  const plegar = () => fijar(true);
  setTimeout(plegar, 5000);
  mapa.once('dragstart', plegar);
}
