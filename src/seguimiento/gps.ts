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
  private vigilancia: number | null = null;
  private oyentes = new Set<() => void>();

  get activo(): boolean {
    return this.vigilancia !== null;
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
    this.vigilancia = null;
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
