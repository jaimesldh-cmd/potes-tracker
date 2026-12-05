import { mostrarAviso } from '../ui/avisos';

/**
 * GPS del móvil con watchPosition. Funciona sin datos: solo necesita cielo.
 * Avisa a los suscriptores con cada posición nueva y cuando se enciende o se apaga.
 */

export interface Posicion {
  lat: number;
  lon: number;
  /** Precisión en metros. */
  precision: number;
  /** Momento de la lectura (ms). */
  t: number;
}

export class Gps {
  ultima: Posicion | null = null;
  /** Posiciones de mentira para ver cómo funciona sin estar allí. */
  simulando = false;
  private vigilancia: number | null = null;
  private reloj: number | null = null;
  private oyentes = new Set<() => void>();

  get activo(): boolean {
    return this.vigilancia !== null || this.reloj !== null;
  }

  /**
   * Simulación: recorre unos puntos dando un paso cada medio segundo, como si fueras
   * andando muy deprisa. Sustituye al GPS hasta que se pare.
   */
  simular(posiciones: [lat: number, lon: number][]): void {
    this.parar();
    if (posiciones.length === 0) return;
    this.simulando = true;
    let i = 0;
    // Al llegar al final se queda en el último punto (sigue «activo» hasta «Terminar»).
    const paso = () => {
      const [lat, lon] = posiciones[Math.min(i++, posiciones.length - 1)];
      this.ultima = { lat, lon, precision: 8, t: Date.now() };
      this.avisar();
    };
    this.reloj = window.setInterval(paso, 500);
    paso();
  }

  iniciar(): void {
    if (this.activo) return;
    if (!('geolocation' in navigator)) {
      mostrarAviso('Este navegador no deja usar la ubicación.');
      return;
    }
    this.vigilancia = navigator.geolocation.watchPosition(
      (p) => {
        this.ultima = { lat: p.coords.latitude, lon: p.coords.longitude, precision: p.coords.accuracy, t: p.timestamp };
        this.avisar();
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) {
          mostrarAviso('Sin permiso para usar la ubicación. Actívalo en los ajustes del navegador.');
          this.parar();
        } else {
          mostrarAviso('Todavía no hay señal GPS. Sigue intentándolo…');
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
    );
    this.avisar();
  }

  parar(): void {
    if (this.vigilancia !== null) navigator.geolocation.clearWatch(this.vigilancia);
    if (this.reloj !== null) clearInterval(this.reloj);
    this.vigilancia = null;
    this.reloj = null;
    this.simulando = false;
    this.ultima = null;
    this.avisar();
  }

  alCambiar(fn: () => void): () => void {
    this.oyentes.add(fn);
    return () => this.oyentes.delete(fn);
  }

  private avisar(): void {
    for (const fn of this.oyentes) fn();
  }
}
