import L from 'leaflet';
import { HOTEL, ZOOM_INICIAL, ZOOM_MAXIMO } from '../config';
import { mostrarAviso } from '../ui/avisos';
import { CAPA_POR_DEFECTO, crearCapasBase, type CapaBase } from './capas-base';
import { anadirHotel } from './hotel';

const CLAVE_CAPA = 'potes-tracker:capa-base';

export interface MapaApp {
  mapa: L.Map;
  capas: CapaBase[];
  /** Mapa base que se ve ahora. */
  actual(): CapaBase;
  /** Cambia el mapa base (desde «Tipo de mapa» del menú) y lo recuerda. */
  elegir(id: string): void;
  alCambiar(fn: () => void): void;
}

export function crearMapa(contenedor: HTMLElement): MapaApp {
  const mapa = L.map(contenedor, {
    center: [HOTEL.lat, HOTEL.lon],
    zoom: ZOOM_INICIAL,
    maxZoom: ZOOM_MAXIMO,
    zoomControl: false,
    attributionControl: false,
  });

  // + y −: solo en PC (en el móvil se acerca con los dedos; lo oculta el CSS).
  L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  const creditos = L.control
    .attribution({ prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' })
    .addTo(mapa);

  const capas = crearCapasBase();
  const guardada = leerCapaGuardada();
  let actual =
    capas.find((c) => c.id === guardada) ?? capas.find((c) => c.id === CAPA_POR_DEFECTO) ?? capas[0];

  for (const c of capas) vigilarErrores(c);
  actual.capa.addTo(mapa);
  const enseñarCreditos = creditosFugaces(creditos.getContainer()!);

  const oyentes: (() => void)[] = [];
  const elegir = (id: string) => {
    const nueva = capas.find((c) => c.id === id);
    if (!nueva || nueva === actual) return;
    mapa.removeLayer(actual.capa);
    nueva.capa.addTo(mapa);
    actual = nueva;
    guardarCapa(id);
    enseñarCreditos();
    for (const fn of oyentes) fn();
  };

  anadirHotel(mapa);

  return { mapa, capas, actual: () => actual, elegir, alCambiar: (fn) => oyentes.push(fn) };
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
          : `El mapa «${nombre}» no está cargando bien. Prueba otro en el menú ☰, «Tipo de mapa».`,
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
 * Créditos de los mapas (obligatorios por las licencias del IGN, Esri y OpenStreetMap):
 * se ven unos segundos al abrir la app y al cambiar de mapa, y luego desaparecen para
 * no estorbar. Siempre están en el menú, en «Tipo de mapa».
 */
function creditosFugaces(contenedor: HTMLElement): () => void {
  contenedor.classList.add('creditos');
  let temporizador = 0;
  const enseñar = () => {
    contenedor.classList.remove('creditos--oculto');
    clearTimeout(temporizador);
    temporizador = window.setTimeout(() => contenedor.classList.add('creditos--oculto'), 6000);
  };
  enseñar();
  return enseñar;
}
