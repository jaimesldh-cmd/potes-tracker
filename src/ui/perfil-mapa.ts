import type L from 'leaflet';
import { encuadrar, type CapaRutas } from '../map/rutas';
import type { Ruta } from '../store/tipos';
import { Perfil, type MarcaPerfil } from './perfil';

/**
 * Móvil: el perfil de altitud sobre el mapa. En el móvil la ficha tapa el mapa, así que
 * desde la ficha se puede dejar solo el perfil en una barra abajo, con la ruta encima:
 * al pasar el dedo por la gráfica se mueve el punto por la ruta, como en el ordenador.
 * La × (o el «atrás» del móvil) vuelve a la ficha. La entrada del historial la deja el
 * panel al cederla (Panel.cederHistoria).
 */
export class PerfilEnMapa {
  private readonly barra: HTMLElement;
  private readonly perfil: Perfil;
  private abierta = false;
  private oyentes: (() => void)[] = [];
  /** Ruta que se está viendo. */
  id: string | null = null;

  constructor(
    private readonly mapa: L.Map,
    private readonly capaRutas: CapaRutas,
    /** Al cerrar la barra: volver a la ficha. */
    private readonly alCerrar: () => void,
  ) {
    this.barra = document.createElement('section');
    this.barra.className = 'perfil-mapa';
    this.barra.setAttribute('aria-label', 'Perfil de altitud sobre el mapa');
    this.barra.hidden = true;
    this.barra.innerHTML = `
      <header class="perfil-mapa__cabecera">
        <span class="perfil-mapa__color" aria-hidden="true"></span>
        <div class="perfil-mapa__titulo">
          <h2 class="perfil-mapa__nombre"></h2>
          <p class="perfil-mapa__ayuda">Pasa el dedo por la gráfica</p>
        </div>
        <button type="button" class="perfil-mapa__cerrar" aria-label="Volver a la ficha">×</button>
      </header>
      <div class="perfil-mapa__grafica"></div>`;
    document.getElementById('app')!.append(this.barra);
    this.perfil = new Perfil(this.barra.querySelector('.perfil-mapa__grafica')!, (pos) =>
      this.capaRutas.moverCursor(pos),
    );
    this.barra.querySelector('.perfil-mapa__cerrar')!.addEventListener('click', () => history.back());
    window.addEventListener('popstate', () => {
      if (this.abierta) this.cerrar(true);
    });
  }

  /** Abre la barra. Con la ruta iniciada no se encuadra: el mapa te sigue a ti. */
  abrir(ruta: Ruta, marcas: MarcaPerfil[], encuadrarRuta = true): void {
    this.barra.querySelector<HTMLElement>('.perfil-mapa__color')!.style.background = ruta.color;
    this.barra.querySelector('.perfil-mapa__nombre')!.textContent = ruta.nombre;
    this.barra.hidden = false;
    this.abierta = true;
    this.id = ruta.id;
    document.body.classList.add('con-perfil-mapa');
    for (const fn of this.oyentes) fn();
    this.perfil.mostrar(ruta, marcas);
    this.barra.querySelector('.perfil-mapa__ayuda')!.textContent = encuadrarRuta
      ? 'Pasa el dedo por la gráfica'
      : 'El punto azul eres tú. Pasa el dedo por la gráfica';
    document.documentElement.style.setProperty('--alto-perfil', `${this.barra.offsetHeight}px`);
    const limites = encuadrarRuta ? this.capaRutas.limites(ruta.id) : undefined;
    if (limites) encuadrar(this.mapa, [limites], { abajo: this.barra.offsetHeight });
  }

  /** Dónde estás en la gráfica (con la ruta iniciada). */
  fijarPosicion(km: number | null): void {
    this.perfil.fijarPosicion(km);
  }

  /** Al abrirse o cerrarse. */
  alCambiar(fn: () => void): void {
    this.oyentes.push(fn);
  }

  estaAbierta(): boolean {
    return this.abierta;
  }

  /** Cierra la barra (volver: true, para abrir otra vez la ficha). */
  cerrar(volver = false): void {
    if (!this.abierta) return;
    this.abierta = false;
    this.id = null;
    this.barra.hidden = true;
    document.body.classList.remove('con-perfil-mapa');
    this.capaRutas.moverCursor(null);
    for (const fn of this.oyentes) fn();
    if (volver) this.alCerrar();
  }
}
