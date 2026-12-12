import L from 'leaflet';
import type { Estado } from '../estado';
import type { Ruta } from '../store/tipos';

/**
 * Rutas en el mapa (convenciones del prototipo de Manuel):
 * - cada ruta de su color, con un halo blanco debajo para que se vea sobre el satélite;
 * - bolita verde en el inicio y roja en el final (la verde algo mayor, para que en las
 *   circulares se vean las dos), con «Inicio · nombre» / «Final · nombre» al pasar;
 * - la seleccionada va encima y más gruesa; las demás se atenúan.
 * Cada tramo es una línea aparte: no se une con una recta lo que no se recorrió andando.
 */

const PANEL_RUTAS = 'rutas';
const PANEL_BOLITAS = 'bolitas';
const PANEL_CURSOR = 'cursor-perfil';

interface Capas {
  grupo: L.FeatureGroup;
  halo: L.Polyline;
  linea: L.Polyline;
  inicio: L.CircleMarker;
  final: L.CircleMarker;
  limites: L.LatLngBounds;
}

export class CapaRutas {
  private capas = new Map<string, Capas>();
  private cursor: L.CircleMarker;
  private hecho: L.Polyline | null = null;
  /** Ruta destacada sin abrir su ficha (la tarjeta del carrusel que se está viendo). */
  private resaltada: string | null = null;
  /** Con una ruta iniciada solo se ve esa; las demás desaparecen del mapa. */
  private unica: string | null = null;

  /** Qué pasa al tocar una ruta en el mapa (por defecto, abrir su ficha). */
  alTocar: (id: string) => void = (id) => this.estado.seleccionar(id);

  constructor(
    private readonly mapa: L.Map,
    private readonly estado: Estado,
  ) {
    crearPanel(mapa, PANEL_RUTAS, 450);
    crearPanel(mapa, PANEL_BOLITAS, 610);
    crearPanel(mapa, PANEL_CURSOR, 620).style.pointerEvents = 'none';

    this.cursor = L.circleMarker([0, 0], {
      pane: PANEL_CURSOR,
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#1c1f1d',
      fillOpacity: 1,
      interactive: false,
    });

    estado.alCambiar(() => this.pintar());
  }

  limites(id: string): L.LatLngBounds | undefined {
    return this.capas.get(id)?.limites;
  }

  /** Límites de todas las rutas visibles. */
  limitesVisibles(): L.LatLngBounds[] {
    return [...this.capas.entries()].filter(([id]) => this.estado.esVisible(id)).map(([, c]) => c.limites);
  }

  /** Punto que sigue al cursor del perfil de altitud. */
  moverCursor(posicion: [number, number] | null): void {
    if (posicion === null) {
      this.cursor.remove();
      return;
    }
    this.cursor.setLatLng(posicion);
    if (!this.mapa.hasLayer(this.cursor)) this.cursor.addTo(this.mapa);
  }

  /**
   * Con la ruta iniciada, lo ya andado se pinta en gris por encima (cada tramo aparte).
   * `lineas` son los trozos hechos; vacío o null lo quita.
   */
  marcarHecho(lineas: [number, number][][] | null): void {
    if (!lineas || lineas.every((l) => l.length < 2)) {
      this.hecho?.remove();
      this.hecho = null;
      return;
    }
    if (!this.hecho) {
      this.hecho = L.polyline([], {
        pane: PANEL_RUTAS,
        color: '#495057',
        weight: 6,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
        className: 'ruta__hecho',
      }).addTo(this.mapa);
    }
    this.hecho.setLatLngs(lineas);
    this.hecho.bringToFront();
  }

  /** Deja en el mapa solo esta ruta (null: vuelven las elegidas en la lista). */
  soloRuta(id: string | null): void {
    if (this.unica === id) return;
    this.unica = id;
    this.pintar();
  }

  resaltar(id: string | null): void {
    if (this.resaltada === id) return;
    this.resaltada = id;
    this.pintar();
  }

  private pintar(): void {
    const seleccionada = this.estado.seleccionada ?? this.resaltada;

    // Las rutas quitadas por el administrador desaparecen del mapa.
    for (const [id, c] of this.capas) {
      if (!this.estado.rutas.some((r) => r.id === id) && this.mapa.hasLayer(c.grupo)) c.grupo.remove();
    }
    for (const ruta of this.estado.rutas) {
      const c = this.capas.get(ruta.id) ?? this.crear(ruta);
      const visible = this.unica ? this.unica === ruta.id : this.estado.esVisible(ruta.id);
      if (visible && !this.mapa.hasLayer(c.grupo)) c.grupo.addTo(this.mapa);
      if (!visible && this.mapa.hasLayer(c.grupo)) c.grupo.remove();

      const elegida = seleccionada === ruta.id;
      const atenuada = seleccionada !== null && !elegida;
      c.linea.setStyle({ weight: elegida ? 6 : 4, opacity: atenuada ? 0.45 : 1 });
      c.halo.setStyle({ weight: elegida ? 11 : 8, opacity: atenuada ? 0.35 : 0.9 });
      for (const b of [c.inicio, c.final]) b.setStyle({ opacity: atenuada ? 0.5 : 1, fillOpacity: atenuada ? 0.5 : 1 });
    }

    // La seleccionada, encima de las demás.
    const elegida = seleccionada ? this.capas.get(seleccionada) : undefined;
    if (elegida && this.mapa.hasLayer(elegida.grupo)) {
      elegida.halo.bringToFront();
      elegida.linea.bringToFront();
      elegida.inicio.bringToFront();
      elegida.final.bringToFront();
    }

    if (!this.estado.seleccionada) this.moverCursor(null);
  }

  private crear(ruta: Ruta): Capas {
    const lineas = ruta.tramos.map((t) => t.map(([lat, lon]) => L.latLng(lat, lon)));
    const comun: L.PolylineOptions = { pane: PANEL_RUTAS, lineCap: 'round', lineJoin: 'round' };
    const halo = L.polyline(lineas, { ...comun, color: '#ffffff', weight: 8, opacity: 0.9, interactive: false });
    const linea = L.polyline(lineas, { ...comun, color: ruta.color, weight: 4 });
    // Con función: si el administrador cambia el nombre, el texto sale ya cambiado.
    linea.bindTooltip(() => ruta.nombre, { sticky: true });

    const bolita = (pos: [number, number], color: string, radio: number, texto: string) =>
      L.circleMarker(pos, {
        pane: PANEL_BOLITAS,
        radius: radio,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 1,
      }).bindTooltip(() => `${texto} · ${ruta.nombre}`, { direction: 'top', offset: [0, -radio] });

    // La verde, algo mayor, para que en las circulares se vean las dos.
    const inicio = bolita(ruta.inicio, '#2f9e44', 8, 'Inicio');
    const final = bolita(ruta.final, '#e03131', 5.5, 'Final');

    const grupo = L.featureGroup([halo, linea, inicio, final]);
    const elegir = (e: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e);
      this.alTocar(ruta.id);
    };
    linea.on('click', elegir);
    inicio.on('click', elegir);
    final.on('click', elegir);

    const capas: Capas = { grupo, halo, linea, inicio, final, limites: linea.getBounds() };
    this.capas.set(ruta.id, capas);
    return capas;
  }
}

function crearPanel(mapa: L.Map, nombre: string, z: number): HTMLElement {
  const panel = mapa.getPane(nombre) ?? mapa.createPane(nombre);
  panel.style.zIndex = String(z);
  return panel;
}

/** Encuadra unos límites, dejando sitio para lo que tape el mapa por abajo (el panel en móvil). */
export function encuadrar(mapa: L.Map, limites: L.LatLngBounds[], opciones: { extra?: L.LatLng; abajo?: number } = {}): void {
  const total = L.latLngBounds([]);
  for (const l of limites) total.extend(l);
  if (opciones.extra) total.extend(opciones.extra);
  if (!total.isValid()) return;
  mapa.fitBounds(total, {
    paddingTopLeft: [24, 24],
    // A la derecha, sitio para + y − (solo en PC; en el móvil no están).
    paddingBottomRight: [window.innerWidth >= 900 ? 64 : 24, 24 + (opciones.abajo ?? 0)],
    maxZoom: 15,
  });
}
