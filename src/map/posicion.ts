import L from 'leaflet';
import type { Gps } from '../seguimiento/gps';

/**
 * Tu posición en el mapa (punto azul con el círculo de precisión) y el botón
 * «Dónde estoy». Mientras se sigue, el mapa se mueve contigo; si mueves el mapa
 * con el dedo, deja de seguirte hasta que vuelvas a pulsar el botón.
 */

const PANEL = 'posicion';

export class CapaPosicion {
  siguiendo = false;
  private punto: L.CircleMarker;
  private circulo: L.Circle;
  private boton: HTMLButtonElement;
  private primera = true;
  /** Si hay una ruta iniciada, el botón no apaga el GPS. */
  bloqueado = false;

  constructor(
    private readonly mapa: L.Map,
    private readonly gps: Gps,
  ) {
    const panel = mapa.createPane(PANEL);
    panel.style.zIndex = '630';
    panel.style.pointerEvents = 'none';
    this.circulo = L.circle([0, 0], {
      pane: PANEL,
      radius: 1,
      color: '#1c7ed6',
      weight: 1,
      fillColor: '#1c7ed6',
      fillOpacity: 0.12,
      interactive: false,
    });
    this.punto = L.circleMarker([0, 0], {
      pane: PANEL,
      radius: 8,
      color: '#ffffff',
      weight: 3,
      fillColor: '#1c7ed6',
      fillOpacity: 1,
      interactive: false,
      className: 'posicion__punto',
    });

    const Control = L.Control.extend({
      onAdd: () => {
        const div = L.DomUtil.create('div', 'leaflet-bar control-ubicacion');
        const boton = L.DomUtil.create('button', 'control-ubicacion__boton', div);
        boton.type = 'button';
        boton.innerHTML =
          '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" stroke-width="2"/></svg>';
        L.DomEvent.disableClickPropagation(div);
        L.DomEvent.on(boton, 'click', () => this.pulsar());
        this.boton = boton;
        return div;
      },
    });
    this.boton = document.createElement('button');
    new Control({ position: 'topright' }).addTo(mapa);

    mapa.on('dragstart', () => {
      if (this.siguiendo) {
        this.siguiendo = false;
        this.pintarBoton();
      }
    });
    gps.alCambiar(() => this.actualizar());
    this.pintarBoton();
  }

  /** Empieza a seguir tu posición (lo usa también «Iniciar ruta»). */
  seguir(): void {
    this.siguiendo = true;
    this.primera = true;
    this.gps.iniciar();
    this.centrar();
    this.pintarBoton();
  }

  /** Deja de mover el mapa contigo (p. ej. para enseñar la ruta entera). */
  soltar(): void {
    this.siguiendo = false;
    this.pintarBoton();
  }

  private pulsar(): void {
    if (!this.gps.activo) {
      this.primera = true;
      this.seguir();
    } else if (this.gps.simulando) {
      this.siguiendo = !this.siguiendo;
      if (this.siguiendo) this.centrar();
      this.pintarBoton();
    } else if (!this.siguiendo) {
      this.siguiendo = true;
      this.centrar();
      this.pintarBoton();
    } else if (!this.bloqueado) {
      this.gps.parar();
    }
  }

  private centrar(): void {
    const p = this.gps.ultima;
    if (!p) return;
    const zoom = this.primera ? Math.max(this.mapa.getZoom(), 15) : this.mapa.getZoom();
    this.primera = false;
    this.mapa.setView([p.lat, p.lon], zoom, { animate: true });
  }

  private actualizar(): void {
    const p = this.gps.ultima;
    if (!this.gps.activo) {
      this.siguiendo = false;
      this.punto.remove();
      this.circulo.remove();
    } else if (p) {
      this.punto.setLatLng([p.lat, p.lon]);
      this.circulo.setLatLng([p.lat, p.lon]).setRadius(p.precision);
      if (!this.mapa.hasLayer(this.circulo)) this.circulo.addTo(this.mapa);
      if (!this.mapa.hasLayer(this.punto)) this.punto.addTo(this.mapa);
      if (this.siguiendo) this.centrar();
    }
    this.pintarBoton();
  }

  private pintarBoton(): void {
    const b = this.boton;
    const activo = this.gps.activo;
    b.classList.toggle('control-ubicacion__boton--activo', activo);
    b.classList.toggle('control-ubicacion__boton--siguiendo', activo && this.siguiendo);
    b.setAttribute('aria-pressed', String(activo));
    const texto = !activo
      ? 'Dónde estoy'
      : !this.siguiendo
        ? 'Centrar en mi posición'
        : this.bloqueado
          ? 'Siguiendo tu posición'
          : 'Dejar de usar la ubicación';
    b.title = texto;
    b.setAttribute('aria-label', texto);
  }
}
