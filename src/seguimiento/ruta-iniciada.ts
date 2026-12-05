import { nombreGenerico } from '../capas/descripcion';
import type { IdCapa, Sitio } from '../capas/tipos';
import type { Estado } from '../estado';
import type { CapaPosicion } from '../map/posicion';
import type { Ruta } from '../store/tipos';
import { desnivel, duracion, kilometros } from '../ui/formato';
import { puntosPerfil, type PuntoPerfil } from '../ui/perfil-datos';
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
  /** Al iniciar, para dejar el mapa a la vista (en móvil, recoger el panel). */
  alIniciar: () => void;
}

export class RutaIniciada {
  private ruta: Ruta | null = null;
  private puntos: PuntoPerfil[] = [];
  private kmAnterior: number | null = null;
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
        <p class="seguimiento__nombre"></p>
        <button type="button" class="boton boton--pequeno seguimiento__terminar">Terminar</button>
      </div>
      <div class="seguimiento__cuerpo" aria-live="polite"></div>`;
    this.tarjeta.querySelector('.seguimiento__terminar')!.addEventListener('click', () => this.terminar());
    document.getElementById('app')!.append(this.tarjeta);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.ruta) void this.mantenerPantalla();
    });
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
    this.ultimo = null;
    guardar(id);

    const { estado, posicion, gps } = this.dep;
    if (!estado.esVisible(id)) estado.fijarVisible(id, true);
    estado.seleccionar(id);
    posicion.bloqueado = true;
    posicion.seguir();
    this.quitarGps = gps.alCambiar(() => this.calcular());
    void this.mantenerPantalla();

    this.tarjeta.querySelector('.seguimiento__nombre')!.textContent = ruta.nombre;
    this.tarjeta.hidden = false;
    document.body.classList.add('con-ruta-iniciada');
    this.dep.alIniciar();
    this.calcular();
    this.avisar();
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
    const p = calcularProgreso(this.puntos, ruta.enRuta ?? [], this.dep.ritmo(), pos.lat, pos.lon, this.kmAnterior);
    this.ultimo = p;
    if (!p.lejos) this.kmAnterior = p.enRuta.km;
    this.tarjeta.classList.toggle('seguimiento--fuera', p.fuera);
    cuerpo.replaceChildren(...this.lineas(p));
    for (const fn of this.oyentesProgreso) fn(p, ruta);
  }

  private lineas(p: Progreso): HTMLElement[] {
    if (p.lejos) {
      return [
        linea(`Estás a ${kilometros(p.alInicio)} del inicio, en línea recta.`),
        linea('Cuando llegues a la ruta empezará a contar.', 'seguimiento__linea--suave'),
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
