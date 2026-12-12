import L from 'leaflet';
import { nombreGenerico } from '../capas/descripcion';
import type { IdCapa, Sitio } from '../capas/tipos';
import type { Estado } from '../estado';
import type { CapaPosicion } from '../map/posicion';
import type { CapaRutas } from '../map/rutas';
import { mostrarAviso } from '../ui/avisos';
import { destinoInicio, enlacesNavegacion } from '../ui/navegacion';
import type { Ruta } from '../store/tipos';
import { desnivel, duracion, kilometros } from '../ui/formato';
import { lineasHastaKm, puntosPerfil, type PuntoPerfil } from '../ui/perfil-datos';
import type { Gps } from './gps';
import { calcularProgreso, type Progreso } from './progreso';
import type { Ritmo } from './ritmo';

/**
 * «Iniciar ruta»: enciende el GPS, sigue tu posición en el mapa y enseña arriba una
 * tarjeta con lo hecho y lo que queda. La pantalla se mantiene encendida si el
 * navegador lo permite. Si el móvil cierra la página, al volver sigue la ruta.
 *
 * Preparado para más adelante (CLAUDE.md 6.7): cada cálculo avisa a `alProgreso`,
 * de donde colgarán las fotos que salen al pasar por su sitio.
 */

const CLAVE = 'potes-tracker:ruta-iniciada';
/** Una ruta iniciada hace más de esto no se retoma sola. */
const CADUCIDAD_MS = 24 * 3600 * 1000;

export interface DependenciasSeguimiento {
  estado: Estado;
  gps: Gps;
  posicion: CapaPosicion;
  ritmo: () => Ritmo;
  sitio: (capa: IdCapa, id: string) => Sitio | undefined;
  mapa: L.Map;
  capaRutas: CapaRutas;
  /** Píxeles del mapa que tapa el panel por abajo. */
  tapaMapa: () => number;
  /** Al iniciar, para dejar el mapa a la vista (en móvil, recoger el panel). */
  alIniciar: () => void;
  /** Vuelve a abrir la ficha de la ruta (al tocar su nombre en la tarjeta). */
  abrirFicha: () => void;
  /** Botón «＋»: añadir al mapa algo que no sale (un refugio, una fuente…). */
  anadirSitio: () => void;
  /** Botón «Perfil»: enseña u oculta el perfil de altitud sobre el mapa (móvil). */
  alternarPerfil: () => void;
}

/** Paso de la simulación: unos 150 m cada medio segundo. */
const PASO_SIMULACION_KM = 0.15;

export class RutaIniciada {
  private ruta: Ruta | null = null;
  private puntos: PuntoPerfil[] = [];
  private kmAnterior: number | null = null;
  /** Si en la última posición estabas lejos de la ruta (null: aún no se sabe). */
  private estabaLejos: boolean | null = null;
  private haciaInicio: L.Polyline;
  private tarjeta: HTMLElement;
  private bloqueoPantalla: WakeLockSentinel | null = null;
  private quitarGps: (() => void) | null = null;
  private oyentes = new Set<() => void>();
  private oyentesProgreso = new Set<(p: Progreso, ruta: Ruta) => void>();
  ultimo: Progreso | null = null;

  constructor(private readonly dep: DependenciasSeguimiento) {
    this.tarjeta = document.createElement('section');
    this.tarjeta.className = 'seguimiento';
    this.tarjeta.hidden = true;
    this.tarjeta.setAttribute('aria-label', 'Ruta iniciada');
    this.tarjeta.innerHTML = `
      <div class="seguimiento__cabecera">
        <span class="seguimiento__vivo" aria-hidden="true"></span>
        <button type="button" class="seguimiento__nombre" aria-label="Ver la ficha de la ruta"></button>
        <span class="seguimiento__simulacion" hidden>Simulación</span>
        <button type="button" class="boton boton--pequeno seguimiento__anadir" aria-label="Añadir algo al mapa" title="Añadir algo al mapa (un refugio, una fuente…)">＋</button>
        <button type="button" class="boton boton--pequeno seguimiento__perfil" aria-pressed="false">Perfil</button>
        <button type="button" class="boton boton--pequeno seguimiento__terminar">Terminar</button>
      </div>
      <div class="seguimiento__barra" hidden><span></span></div>
      <div class="seguimiento__cuerpo" aria-live="polite"></div>`;
    this.haciaInicio = L.polyline([], {
      color: '#1c7ed6',
      weight: 3,
      dashArray: '2 8',
      lineCap: 'round',
      interactive: false,
    });
    this.tarjeta.querySelector('.seguimiento__terminar')!.addEventListener('click', () => this.terminar());
    this.tarjeta.querySelector('.seguimiento__nombre')!.addEventListener('click', () => this.dep.abrirFicha());
    this.tarjeta.querySelector('.seguimiento__perfil')!.addEventListener('click', () => this.dep.alternarPerfil());
    this.tarjeta.querySelector('.seguimiento__anadir')!.addEventListener('click', () => this.dep.anadirSitio());
    document.getElementById('app')!.append(this.tarjeta);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.ruta) void this.mantenerPantalla();
    });
  }

  /** Pinta el botón «Perfil» como pulsado o no. */
  marcarPerfil(abierto: boolean): void {
    this.tarjeta.querySelector('.seguimiento__perfil')!.setAttribute('aria-pressed', String(abierto));
  }

  /** Ruta iniciada (la ruta entera). */
  get rutaActual(): Ruta | null {
    return this.ruta;
  }

  get id(): string | null {
    return this.ruta?.id ?? null;
  }

  iniciar(id: string): void {
    const ruta = this.dep.estado.ruta(id);
    if (!ruta) return;
    if (this.ruta) this.terminar();
    this.ruta = ruta;
    this.puntos = puntosPerfil(ruta);
    this.kmAnterior = null;
    this.estabaLejos = null;
    this.ultimo = null;
    guardar(id);

    const { estado, posicion, gps } = this.dep;
    if (!estado.esVisible(id)) estado.fijarVisible(id, true);
    estado.seleccionar(id);
    this.dep.capaRutas.soloRuta(id);
    posicion.bloqueado = true;
    posicion.seguir();
    this.quitarGps = gps.alCambiar(() => this.calcular());
    void this.mantenerPantalla();

    this.tarjeta.querySelector('.seguimiento__nombre')!.textContent = ruta.nombre;
    this.tarjeta.hidden = false;
    this.tarjeta.classList.remove('seguimiento--entra');
    void this.tarjeta.offsetWidth; // reinicia la animación de entrada
    this.tarjeta.classList.add('seguimiento--entra');
    document.body.classList.add('con-ruta-iniciada');
    this.dep.alIniciar();
    this.pintarSimulacion();
    mostrarAviso(`Ruta iniciada: ${ruta.nombre}. El punto azul eres tú.`);
    this.calcular();
    this.avisar();
  }

  /** Recorre la ruta con posiciones de mentira para ver cómo será (sin salir de casa). */
  simular(): void {
    const ruta = this.ruta;
    if (!ruta) return;
    const posiciones: [number, number][] = [];
    let siguiente = 0;
    for (const p of this.puntos) {
      if (p.km >= siguiente) {
        posiciones.push([p.lat, p.lon]);
        siguiente = p.km + PASO_SIMULACION_KM;
      }
    }
    const ultimo = this.puntos[this.puntos.length - 1];
    posiciones.push([ultimo.lat, ultimo.lon]);
    this.kmAnterior = null;
    this.estabaLejos = null;
    this.dep.gps.simular(posiciones);
    this.dep.posicion.seguir();
    this.pintarSimulacion();
    mostrarAviso('Simulación: así se verá cuando estéis en la ruta. «Terminar» la para.');
  }

  private pintarSimulacion(): void {
    this.tarjeta.querySelector<HTMLElement>('.seguimiento__simulacion')!.hidden = !this.dep.gps.simulando;
  }

  terminar(): void {
    if (!this.ruta) return;
    this.ruta = null;
    this.ultimo = null;
    borrar();
    this.quitarGps?.();
    this.quitarGps = null;
    this.dep.posicion.bloqueado = false;
    this.dep.gps.parar();
    this.dep.capaRutas.marcarHecho(null);
    this.dep.capaRutas.soloRuta(null);
    this.haciaInicio.remove();
    void this.bloqueoPantalla?.release().catch(() => undefined);
    this.bloqueoPantalla = null;
    this.tarjeta.hidden = true;
    document.body.classList.remove('con-ruta-iniciada');
    this.avisar();
  }

  /** Si había una ruta iniciada (el móvil cerró la página), la retoma. */
  retomar(): void {
    const guardada = leer();
    if (guardada && this.dep.estado.ruta(guardada)) this.iniciar(guardada);
  }

  alCambiar(fn: () => void): void {
    this.oyentes.add(fn);
  }

  /** Cada nueva posición calculada sobre la ruta. */
  alProgreso(fn: (p: Progreso, ruta: Ruta) => void): void {
    this.oyentesProgreso.add(fn);
  }

  private avisar(): void {
    for (const fn of this.oyentes) fn();
  }

  private calcular(): void {
    const ruta = this.ruta;
    if (!ruta) return;
    const cuerpo = this.tarjeta.querySelector<HTMLElement>('.seguimiento__cuerpo')!;
    const pos = this.dep.gps.ultima;
    if (!this.dep.gps.activo) {
      this.tarjeta.querySelector<HTMLElement>('.seguimiento__barra')!.hidden = true;
      cuerpo.replaceChildren(
        linea('El GPS está apagado o sin permiso.', 'seguimiento__linea--aviso'),
        linea('Pulsa el botón de ubicación del mapa para volver a intentarlo.', 'seguimiento__linea--suave'),
      );
      return;
    }
    if (!pos) {
      cuerpo.replaceChildren(linea('Buscando señal GPS…', 'seguimiento__linea--suave'));
      return;
    }
    const p = calcularProgreso(this.puntos, ruta.enRuta ?? [], this.dep.ritmo(), pos.lat, pos.lon, this.kmAnterior, ruta.estadisticas.distancia);
    this.ultimo = p;
    if (!p.lejos) this.kmAnterior = p.enRuta.km;
    this.tarjeta.classList.toggle('seguimiento--fuera', p.fuera && !p.lejos);
    cuerpo.replaceChildren(...this.lineas(p));
    this.pintarMapa(p, pos.lat, pos.lon);
    const barra = this.tarjeta.querySelector<HTMLElement>('.seguimiento__barra')!;
    barra.hidden = p.lejos;
    barra.querySelector('span')!.style.width = `${Math.round((p.kmHechos / p.kmTotal) * 100)}%`;
    for (const fn of this.oyentesProgreso) fn(p, ruta);
  }

  private lineas(p: Progreso): HTMLElement[] {
    if (p.lejos) {
      const ruta = this.ruta!;
      const destino = destinoInicio(ruta);
      const botones = document.createElement('div');
      botones.className = 'seguimiento__botones';
      const ir = document.createElement('a');
      ir.className = 'boton boton--pequeno boton--principal';
      ir.textContent = 'Cómo llegar al inicio';
      ir.href = enlacesNavegacion(destino.lat, destino.lon, `Inicio: ${ruta.nombre}`)[0].url;
      ir.target = '_blank';
      ir.rel = 'noopener';
      const sim = document.createElement('button');
      sim.type = 'button';
      sim.className = 'boton boton--pequeno';
      sim.textContent = 'Ver simulación';
      sim.addEventListener('click', () => this.simular());
      botones.append(ir, sim);
      return [
        linea(`Estás a ${kilometros(p.alInicio)} del inicio, en línea recta.`),
        linea('Cuando llegues, el punto azul irá avanzando por la ruta y aquí verás lo que queda.', 'seguimiento__linea--suave'),
        botones,
      ];
    }
    const salida = [
      datos([
        ['Hecho', kilometros(p.kmHechos * 1000)],
        ['Quedan', kilometros(p.kmQuedan * 1000)],
      ]),
      datos([
        ['Desnivel que queda', desnivel(p.subidaQueda, p.bajadaQueda)],
        ['Andando', `≈ ${duracion(p.tiempoQueda)}`],
      ]),
    ];
    if (p.proximo) {
      const s = this.dep.sitio(p.proximo.sitio.capa, p.proximo.sitio.id);
      const tipo = s ? nombreGenerico(p.proximo.sitio.capa, s) : p.proximo.sitio.capa === 'agua' ? 'Fuente' : 'Refugio';
      const nombre = s?.t.name ? `${s.t.name} (${tipo.toLowerCase()})` : tipo;
      const falta = p.proximo.faltan < 0.05 ? 'aquí al lado' : `en ${kilometros(p.proximo.faltan * 1000)}`;
      salida.push(linea(`Próximo: ${nombre}, ${falta}`, `seguimiento__linea--${p.proximo.sitio.capa}`));
    }
    if (p.fuera) salida.push(linea(`Te has alejado ${Math.round(p.enRuta.distancia)} m del camino`, 'seguimiento__linea--aviso'));
    return salida;
  }

  /**
   * Mapa: lejos de la ruta, se ve la ruta entera y una línea de puntos hasta el inicio;
   * en la ruta, el mapa te sigue y lo andado se pinta en gris.
   */
  private pintarMapa(p: Progreso, lat: number, lon: number): void {
    const { mapa, capaRutas, posicion } = this.dep;
    if (p.lejos) {
      capaRutas.marcarHecho(null);
      this.haciaInicio.setLatLngs([[lat, lon], [this.puntos[0].lat, this.puntos[0].lon]]);
      if (!mapa.hasLayer(this.haciaInicio)) this.haciaInicio.addTo(mapa);
      if (this.estabaLejos !== true) {
        // Al empezar lejos: enseñar dónde estás tú y dónde está la ruta.
        posicion.soltar();
        const limites = capaRutas.limites(this.ruta!.id);
        if (limites) {
          const arriba = this.tarjeta.getBoundingClientRect().bottom - mapa.getContainer().getBoundingClientRect().top;
          mapa.fitBounds(L.latLngBounds([[lat, lon]]).extend(limites), {
            paddingTopLeft: [24, Math.max(24, arriba + 16)],
            paddingBottomRight: [64, 24 + this.dep.tapaMapa()],
            maxZoom: 15,
          });
        }
      }
    } else {
      this.haciaInicio.remove();
      capaRutas.marcarHecho(lineasHastaKm(this.puntos, p.enRuta.km));
      // Al llegar a la ruta, el mapa empieza a seguirte.
      if (this.estabaLejos !== false && !posicion.siguiendo) posicion.seguir();
    }
    this.estabaLejos = p.lejos;
  }

  private async mantenerPantalla(): Promise<void> {
    try {
      if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
      this.bloqueoPantalla = await navigator.wakeLock.request('screen');
    } catch {
      // El navegador no lo permite (batería baja, sin permiso…): se sigue igual.
    }
  }
}

function linea(texto: string, clase = ''): HTMLElement {
  const p = document.createElement('p');
  p.className = `seguimiento__linea ${clase}`.trim();
  p.textContent = texto;
  return p;
}

function datos(pares: [string, string][]): HTMLElement {
  const dl = document.createElement('dl');
  dl.className = 'seguimiento__datos';
  for (const [n, v] of pares) {
    const div = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = n;
    const dd = document.createElement('dd');
    dd.textContent = v;
    div.append(dt, dd);
    dl.append(div);
  }
  return dl;
}

function guardar(id: string): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ id, t: Date.now() }));
  } catch {
    // sin almacenamiento
  }
}

function borrar(): void {
  try {
    localStorage.removeItem(CLAVE);
  } catch {
    // sin almacenamiento
  }
}

function leer(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as { id?: string; t?: number } | null;
    if (v?.id && typeof v.t === 'number' && Date.now() - v.t < CADUCIDAD_MS) return v.id;
  } catch {
    // valor corrupto
  }
  return null;
}
