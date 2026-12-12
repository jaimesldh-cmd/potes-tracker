import L from 'leaflet';
import { describir } from '../capas/descripcion';
import { CAPAS, type ArchivoCapas, type IdCapa, type Sitio } from '../capas/tipos';
import { idSitioAMano, type CambioSitio } from '../grupo/sitios-a-mano';
import { fecha } from '../ui/formato';

/**
 * Capas de montaña de OpenStreetMap: pueblos, refugios, agua, aparcamientos,
 * miradores, remontes y cumbres. Cada una se activa desde «Qué ver en el mapa» y la
 * elección se recuerda. Iconos en SVG, sin imágenes remotas.
 */

const CLAVE = 'potes-tracker:capas-montana';
const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a>';
const PANEL_PUEBLOS = 'pueblos';
const PANEL_SITIOS = 'sitios';

/**
 * Para que el mapa no se llene de iconos, cada cosa aparece a partir de un zoom.
 * Se hace con clases en el contenedor del mapa (menos-13, menos-14…) y CSS.
 */
export const ZOOM_MINIMO: Record<IdCapa | 'aldeas' | 'nombres-cumbres', number> = {
  pueblos: 0,
  aldeas: 12,
  refugios: 11,
  remontes: 0,
  cumbres: 12,
  'nombres-cumbres': 14,
  miradores: 13,
  aparcamientos: 14,
  agua: 14,
};
const UMBRALES = [...new Set(Object.values(ZOOM_MINIMO))].filter((z) => z > 0);

// Iconos: un círculo de color con un símbolo blanco.
const SIMBOLOS: Record<Exclude<IdCapa, 'pueblos'>, { color: string; svg: string }> = {
  refugios: { color: '#7a3e1d', svg: '<path d="M5 13V9.5L10 6l5 3.5V13h-3v-2.5H8V13z" fill="#fff"/>' },
  agua: { color: '#1c7ed6', svg: '<path d="M10 4.5c2 2.6 3.6 4.7 3.6 6.5a3.6 3.6 0 0 1-7.2 0c0-1.8 1.6-3.9 3.6-6.5z" fill="#fff"/>' },
  aparcamientos: { color: '#364fc7', svg: '<text x="10" y="14.2" text-anchor="middle" font-size="11" font-weight="700" fill="#fff" font-family="system-ui,sans-serif">P</text>' },
  miradores: { color: '#2b8a3e', svg: '<circle cx="7.3" cy="11" r="2.3" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="12.7" cy="11" r="2.3" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M9.6 10.6h.8" stroke="#fff" stroke-width="1.6"/>' },
  remontes: { color: '#862e9c', svg: '<path d="M4 7l12-2.5M10 5.8V9" stroke="#fff" stroke-width="1.4"/><rect x="7" y="9" width="6" height="5" rx="1" fill="#fff"/>' },
  cumbres: { color: '#343a40', svg: '<path d="M4.5 14L10 5.5 15.5 14z" fill="#fff"/>' },
};

export class CapasMontana {
  readonly grupos = new Map<IdCapa, L.LayerGroup>();
  private datos: ArchivoCapas | null = null;
  /** Lo que viene de OpenStreetMap, sin los cambios a mano. */
  private base: ArchivoCapas | null = null;
  private cambios: CambioSitio[] = [];
  private oyentes: (() => void)[] = [];
  /** Botones extra del popup de una fuente o refugio («Ya no está»). */
  accionesPopup: (capa: IdCapa, sitio: Sitio) => HTMLElement | null = () => null;

  constructor(private readonly mapa: L.Map) {
    const pPueblos = mapa.createPane(PANEL_PUEBLOS);
    pPueblos.style.zIndex = '440'; // debajo de las rutas
    pPueblos.style.pointerEvents = 'none';
    mapa.createPane(PANEL_SITIOS).style.zIndex = '605';

    const activas = leerActivas();
    for (const { id } of CAPAS) {
      const grupo = L.layerGroup([], { attribution: OSM });
      this.grupos.set(id, grupo);
      if (activas.has(id)) grupo.addTo(mapa);
    }
    const ajustarZoom = () => {
      const z = mapa.getZoom();
      for (const u of UMBRALES) mapa.getContainer().classList.toggle(`menos-${u}`, z < u);
    };
    mapa.on('zoomend', ajustarZoom);
    ajustarZoom();
  }

  activa(id: IdCapa): boolean {
    const g = this.grupos.get(id);
    return !!g && this.mapa.hasLayer(g);
  }

  /** Enseña u oculta una capa. */
  fijar(id: IdCapa, activa: boolean): void {
    const g = this.grupos.get(id);
    if (!g || activa === this.mapa.hasLayer(g)) return;
    if (activa) g.addTo(this.mapa);
    else g.remove();
    this.guardar();
    this.avisar();
  }

  /** Avisa cuando cambia alguna capa, se cambie desde donde se cambie. */
  alCambiar(fn: () => void): void {
    this.oyentes.push(fn);
  }

  private avisar(): void {
    for (const fn of this.oyentes) fn();
  }

  /** Carga los datos y rellena las capas. */
  cargar(datos: ArchivoCapas): void {
    this.base = datos;
    this.datos = mezclar(datos, this.cambios);
    this.rellenar([...this.grupos.keys()]);
  }

  /** Fuentes y refugios añadidos o quitados a mano (CLAUDE.md 6.9). */
  fijarCambios(cambios: CambioSitio[]): void {
    this.cambios = cambios;
    if (!this.base) return;
    this.datos = mezclar(this.base, cambios);
    this.rellenar([...this.grupos.keys()]);
  }

  /** Los sitios añadidos a mano (para calcular cuáles quedan junto a cada ruta). */
  anadidos(): { capa: 'agua' | 'refugios'; sitio: Sitio }[] {
    return (['agua', 'refugios'] as const).flatMap((capa) =>
      (this.datos?.capas[capa] ?? []).filter((s) => s.t.a_mano).map((sitio) => ({ capa, sitio })),
    );
  }

  /** Los ids de los sitios marcados como «ya no está». */
  quitados(): Set<string> {
    return new Set(this.cambios.filter((c) => c.accion === 'quitado' && c.sitio).map((c) => c.sitio!));
  }

  private rellenar(ids: IdCapa[]): void {
    const datos = this.datos!;
    for (const id of ids) {
      const grupo = this.grupos.get(id)!;
      grupo.clearLayers();
      for (const sitio of datos.capas[id] ?? []) {
        for (const capa of this.crearSitio(id, sitio)) grupo.addLayer(capa);
      }
    }
  }

  /** Cierra los popups abiertos (tras marcar un sitio como «ya no está»). */
  cerrarPopups(): void {
    this.mapa.closePopup();
  }

  sitio(capa: IdCapa, id: string): Sitio | undefined {
    return this.datos?.capas[capa]?.find((s) => s.id === id);
  }

  /** Abre el popup de un sitio (desde «En esta ruta»), activando su capa si hace falta. */
  abrir(capa: IdCapa, id: string): void {
    const grupo = this.grupos.get(capa);
    if (!grupo) return;
    this.fijar(capa, true);
    grupo.eachLayer((l) => {
      if ((l as L.Marker & { idSitio?: string }).idSitio === id && l instanceof L.Marker) {
        this.mapa.setView(l.getLatLng(), Math.max(this.mapa.getZoom(), 15));
        l.openPopup();
      }
    });
  }

  private crearSitio(capa: IdCapa, s: Sitio): L.Layer[] {
    if (capa === 'pueblos') {
      const aldea = s.t.place === 'hamlet';
      const icono = L.divIcon({
        className: `pueblo ${aldea ? `pueblo--aldea desde-${ZOOM_MINIMO.aldeas}` : 'pueblo--grande'}`,
        html: `<span>${escapar(s.t.name ?? '')}</span>`,
        iconSize: undefined,
        iconAnchor: [0, 0],
      });
      // Se puede tocar el nombre para cambiarlo o quitarlo (CLAUDE.md 6.9).
      const m = L.marker([s.lat, s.lon], { icon: icono, pane: PANEL_PUEBLOS, keyboard: false });
      (m as L.Marker & { idSitio?: string }).idSitio = s.id;
      m.bindPopup(() => {
        const div = popup(capa, s);
        const extra = this.accionesPopup(capa, s);
        if (extra) div.append(extra);
        return div;
      });
      return [m];
    }

    const capas: L.Layer[] = [];
    if (s.linea) {
      capas.push(
        L.polyline(s.linea, { color: '#ffffff', weight: 6, opacity: 0.85, interactive: false, pane: PANEL_SITIOS }),
        L.polyline(s.linea, { color: SIMBOLOS.remontes.color, weight: 3, dashArray: '6 5', pane: PANEL_SITIOS }).bindPopup(
          () => popup(capa, s),
        ),
      );
    }
    const { color, svg } = SIMBOLOS[capa];
    const nombre =
      capa === 'cumbres' && s.t.name
        ? `<span class="sitio__nombre desde-${ZOOM_MINIMO['nombres-cumbres']}">${escapar(s.t.name)}</span>`
        : '';
    const icono = L.divIcon({
      className: `sitio sitio--${capa} desde-${ZOOM_MINIMO[capa]}`,
      html: `<svg viewBox="0 0 20 20" width="22" height="22" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="${color}" stroke="#fff" stroke-width="1.6"/>${svg}</svg>${nombre}`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      popupAnchor: [0, -10],
    });
    const d = describir(capa, s);
    const marcador = L.marker([s.lat, s.lon], { icon: icono, pane: PANEL_SITIOS, title: d.titulo, alt: d.titulo });
    (marcador as L.Marker & { idSitio?: string }).idSitio = s.id;
    marcador.bindPopup(() => {
      const div = popup(capa, s);
      const extra = this.accionesPopup(capa, s);
      if (extra) div.append(extra);
      return div;
    });
    capas.push(marcador);
    return capas;
  }

  private guardar(): void {
    const activas = [...this.grupos].filter(([, g]) => this.mapa.hasLayer(g)).map(([id]) => id);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(activas));
    } catch {
      // Sin almacenamiento: no se recuerda.
    }
  }
}

/** Etiquetas de OSM que se ponen a lo añadido a mano, para que se pinte y describa como los demás. */
const ETIQUETAS_A_MANO: Record<IdCapa, Record<string, string>> = {
  pueblos: { place: 'village' },
  refugios: { amenity: 'shelter' },
  agua: { amenity: 'drinking_water' },
  aparcamientos: { amenity: 'parking' },
  miradores: { tourism: 'viewpoint' },
  remontes: { aerialway: 'station' },
  cumbres: { natural: 'peak' },
};

function quien(c: CambioSitio): string {
  return `${c.autor_nombre ? ` por ${c.autor_nombre}` : ''} el ${fecha(c.cuando)}${c.pendiente ? ' (sin subir aún: falta cobertura)' : ''}`;
}

/** Lo de OSM más lo añadido a mano, con los nombres cambiados y sin lo que «ya no está». */
export function mezclar(base: ArchivoCapas, cambios: CambioSitio[]): ArchivoCapas {
  const orden = [...cambios].sort((a, b) => a.cuando.localeCompare(b.cuando));
  const quitados = new Set(orden.filter((c) => c.accion === 'quitado' && c.sitio).map((c) => c.sitio!));
  const nombres = new Map(orden.filter((c) => c.accion === 'renombrado' && c.sitio).map((c) => [c.sitio!, c]));
  const capas = { ...base.capas };
  for (const { id: capa } of CAPAS) {
    const anadidos: Sitio[] = orden
      .filter((c) => c.accion === 'anadido' && c.capa === capa)
      .map((c) => ({
        id: idSitioAMano(c),
        lat: c.lat,
        lon: c.lon,
        t: {
          ...(c.nombre ? { name: c.nombre } : {}),
          ...ETIQUETAS_A_MANO[capa],
          a_mano: `Añadido a mano${quien(c)}.`,
        },
      }));
    capas[capa] = [...(base.capas[capa] ?? []), ...anadidos]
      .filter((s) => !quitados.has(s.id))
      .map((s) => {
        const r = nombres.get(s.id);
        if (!r) return s;
        return { ...s, t: { ...s.t, name: r.nombre ?? '', renombrado: `Nombre cambiado a mano${quien(r)}.` } };
      });
  }
  return { ...base, capas };
}

function leerActivas(): Set<IdCapa> {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    if (Array.isArray(v)) return new Set(v);
  } catch {
    // valor corrupto: se usan los de por defecto
  }
  return new Set(CAPAS.filter((c) => c.porDefecto).map((c) => c.id));
}

function popup(capa: IdCapa, s: Sitio): HTMLElement {
  const d = describir(capa, s);
  const div = document.createElement('div');
  div.className = 'popup-sitio';
  const h = document.createElement('strong');
  h.textContent = d.titulo;
  div.append(h);
  for (const l of d.lineas) {
    const p = document.createElement('div');
    p.textContent = l;
    div.append(p);
  }
  for (const e of d.enlaces) {
    const a = document.createElement('a');
    a.href = e.url;
    a.textContent = e.texto;
    if (e.url.startsWith('http')) {
      a.target = '_blank';
      a.rel = 'noopener';
    }
    div.append(a);
  }
  return div;
}

/** Icono pequeño para «Qué ver en el mapa». */
export function muestra(id: IdCapa): string {
  if (id === 'pueblos') return '<span class="muestra-capa muestra-capa--pueblos" aria-hidden="true">Aa</span>';
  const { color, svg } = SIMBOLOS[id];
  return `<svg class="muestra-capa" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="${color}"/>${svg}</svg>`;
}

function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export { SIMBOLOS };
