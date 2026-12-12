import { distancia } from '../gpx/geo';
import { nombreGenerico } from '../capas/descripcion';
import type { IdCapa, Sitio, SitioEnRuta } from '../capas/tipos';
import type { Estado } from '../estado';
import type { Ruta } from '../store/tipos';
import { desnivel, duracion, fecha, kilometros, numero } from './formato';
import { destinoFinal, destinoInicio, enlacesNavegacion, textoSalidaLlegada, type Destino } from './navegacion';
import { Perfil, type MarcaPerfil } from './perfil';

/**
 * Ficha de la ruta seleccionada:
 * - nombre, de dónde sale y adónde llega, y una × para cerrarla y deseleccionar;
 * - «Iniciar ruta», bien visible, para seguirla con el GPS;
 * - datos: fecha, longitud, desnivel, tiempos, altitud y, en las lineales, la
 *   distancia en línea recta entre inicio y final;
 * - «Cómo se hace» (logística), si hay datos;
 * - perfil de altitud con las fuentes y refugios marcados (en el móvil, también sobre
 *   el mapa: «Ver el perfil sobre el mapa»);
 * - «Ir al inicio» / «Ir al final» con las apps de navegación;
 * - «En esta ruta»: fuentes y refugios a menos de 150 m, con el km.
 */

export interface DependenciasFicha {
  estado: Estado;
  alMoverCursor: (posicion: [number, number] | null) => void;
  /** Datos de un sitio de las capas (puede no estar cargado aún). */
  sitio: (capa: IdCapa, id: string) => Sitio | undefined;
  /** Enseña un sitio en el mapa. */
  abrirSitio: (capa: IdCapa, id: string) => void;
  /** «Iniciar ruta» / «Terminar ruta». */
  rutaIniciada: () => string | null;
  iniciarRuta: (id: string) => void;
  terminarRuta: () => void;
  /** Más marcas para el perfil (las fotos). */
  marcasExtra: (ruta: Ruta) => MarcaPerfil[];
  /** Móvil: deja solo el perfil sobre el mapa para recorrerlo con el dedo. */
  verPerfilEnMapa: (ruta: Ruta, marcas: MarcaPerfil[]) => void;
}

const COLOR_CAPA: Record<SitioEnRuta['capa'], string> = { agua: '#1c7ed6', refugios: '#7a3e1d' };

export class Ficha {
  private perfil: Perfil;
  private mostrada: string | null = null;
  private readonly estado: Estado;

  constructor(
    private readonly contenedor: HTMLElement,
    private readonly dep: DependenciasFicha,
  ) {
    this.estado = dep.estado;
    contenedor.innerHTML = `
      <header class="ficha__cabecera">
        <span class="ficha__color" aria-hidden="true"></span>
        <div class="ficha__titulo">
          <h2 class="ficha__nombre" tabindex="-1"></h2>
          <p class="ficha__lugares"></p>
        </div>
        <button type="button" class="ficha__cerrar" aria-label="Cerrar la ficha">×</button>
      </header>
      <button type="button" class="boton boton--principal boton--grande ficha__iniciar" data-accion="iniciar"></button>
      <dl class="ficha__datos"></dl>
      <section class="ficha__bloque" data-bloque="logistica" hidden>
        <h3 class="ficha__subtitulo">Cómo se hace</h3>
        <dl class="ficha__logistica"></dl>
      </section>
      <div class="ficha__perfil" aria-label="Perfil de altitud"></div>
      <button type="button" class="boton ficha__perfil-mapa" data-accion="perfil-mapa">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 18l5-7 4 4 4-6 5 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
        Ver el perfil sobre el mapa
      </button>
      <section class="ficha__bloque fotos" data-bloque="fotos" hidden></section>
      <div class="ficha__acciones">
        <details class="ir-a" data-destino="inicio">
          <summary class="boton">Ir al inicio</summary>
          <p class="ir-a__destino"></p>
          <ul class="ir-a__opciones"></ul>
        </details>
        <details class="ir-a" data-destino="final">
          <summary class="boton">Ir al final</summary>
          <p class="ir-a__destino"></p>
          <ul class="ir-a__opciones"></ul>
        </details>
      </div>
      <section class="ficha__bloque" data-bloque="en-ruta" hidden>
        <h3 class="ficha__subtitulo">En esta ruta</h3>
        <ul class="en-ruta"></ul>
        <p class="ficha__nota">A menos de 150 m del camino, según OpenStreetMap. El agua no está garantizada.</p>
      </section>`;

    this.perfil = new Perfil(contenedor.querySelector('.ficha__perfil')!, dep.alMoverCursor);
    contenedor.querySelector('.ficha__cerrar')!.addEventListener('click', () => this.estado.seleccionar(null));
    contenedor.querySelector('[data-accion="perfil-mapa"]')!.addEventListener('click', () => {
      const ruta = this.estado.ruta(this.mostrada);
      if (ruta) dep.verPerfilEnMapa(ruta, this.marcasPerfil(ruta));
    });
    contenedor.querySelector('[data-accion="iniciar"]')!.addEventListener('click', () => {
      if (!this.mostrada) return;
      if (dep.rutaIniciada() === this.mostrada) dep.terminarRuta();
      else dep.iniciarRuta(this.mostrada);
    });
    contenedor.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.estado.seleccionar(null);
    });
    // Abrir un menú «Ir a…» cierra el otro.
    const menus = contenedor.querySelectorAll<HTMLDetailsElement>('.ir-a');
    for (const m of menus) {
      m.addEventListener('toggle', () => {
        if (m.open) for (const otro of menus) if (otro !== m) otro.open = false;
      });
    }
  }

  /** Pinta la ruta si ha cambiado. Devuelve true si es una ruta nueva. */
  /** El administrador ha cambiado el nombre de una ruta. */
  refrescarNombre(): void {
    const ruta = this.estado.ruta(this.mostrada);
    if (ruta) this.contenedor.querySelector('.ficha__nombre')!.textContent = ruta.nombre;
  }

  mostrar(ruta: Ruta): boolean {
    if (this.mostrada === ruta.id) return false;
    this.mostrada = ruta.id;
    this.refrescarIniciar();

    const c = this.contenedor;
    c.querySelector<HTMLElement>('.ficha__color')!.style.background = ruta.color;
    c.querySelector('.ficha__nombre')!.textContent = ruta.nombre;
    const lugares = c.querySelector<HTMLElement>('.ficha__lugares')!;
    lugares.textContent = textoSalidaLlegada(ruta) ?? '';
    lugares.hidden = !lugares.textContent;

    this.pintarDatos(ruta);
    this.pintarLogistica(ruta);
    this.pintarIrA('inicio', destinoInicio(ruta), `Inicio: ${ruta.nombre}`);
    this.pintarIrA('final', destinoFinal(ruta), `Final: ${ruta.nombre}`);
    this.pintarEnRuta(ruta);
    this.perfil.mostrar(ruta, this.marcasPerfil(ruta));
    return true;
  }

  /** Vuelve a pintar «En esta ruta» cuando llegan los datos de las capas. */
  refrescarSitios(): void {
    const ruta = this.estado.ruta(this.mostrada);
    if (ruta) {
      this.pintarEnRuta(ruta);
      this.perfil.mostrar(ruta, this.marcasPerfil(ruta));
    }
  }

  /** Pone «Iniciar ruta» o «Terminar ruta» según esté iniciada esta ruta. */
  refrescarIniciar(): void {
    const boton = this.contenedor.querySelector<HTMLButtonElement>('[data-accion="iniciar"]')!;
    const iniciada = this.mostrada !== null && this.dep.rutaIniciada() === this.mostrada;
    boton.textContent = iniciada ? 'Terminar ruta' : 'Iniciar ruta';
    boton.classList.toggle('boton--principal', !iniciada);
    boton.classList.toggle('boton--peligro', iniciada);
  }

  /** Con la ruta iniciada, marca en el perfil dónde estás (si es la ruta de la ficha). */
  fijarPosicion(id: string | null, km: number | null): void {
    this.perfil.fijarPosicion(id !== null && id === this.mostrada ? km : null);
  }

  /** Marcas del perfil (fuentes y refugios) de una ruta. */
  marcas(ruta: Ruta): MarcaPerfil[] {
    return this.marcasPerfil(ruta);
  }

  olvidar(): void {
    this.mostrada = null;
  }

  enfocar(): void {
    this.contenedor.querySelector<HTMLElement>('.ficha__nombre')!.focus({ preventScroll: true });
  }

  private pintarDatos(ruta: Ruta): void {
    const e = ruta.estadisticas;
    const datos: [string, string][] = [
      ['Fecha', fecha(ruta.fecha)],
      ['Longitud', kilometros(e.distancia)],
      ['Desnivel', desnivel(e.desnivelPositivo, e.desnivelNegativo)],
      ['Tiempo total', duracion(e.tiempoTotal)],
      ['En movimiento', duracion(e.tiempoMovimiento)],
      ['Altitud', `${numero(e.altitudMinima)} – ${numero(e.altitudMaxima)} m`],
    ];
    if (esLineal(ruta)) {
      const recta = distancia(ruta.inicio[0], ruta.inicio[1], ruta.final[0], ruta.final[1]);
      datos.push(['Inicio a final', `${kilometros(recta)} en línea recta`]);
    }
    if (ruta.dificultad) datos.push(['Dificultad', mayuscula(ruta.dificultad)]);
    if (ruta.epoca) datos.push(['Época', ruta.epoca]);
    rellenarDl(this.contenedor.querySelector('.ficha__datos')!, datos, 'ficha__dato');
  }

  private pintarLogistica(ruta: Ruta): void {
    const l = ruta.logistica ?? {};
    const filas: [string, string][] = [];
    if (l.aparcamiento?.nombre) filas.push(['Aparcamiento', l.aparcamiento.nombre]);
    if (l.subida) filas.push(['Cómo se sube', l.subida]);
    if (l.final?.nombre) filas.push(['Dónde se acaba', l.final.nombre]);
    if (l.vuelta) filas.push(['Cómo se vuelve', l.vuelta]);
    if (ruta.notas) filas.push(['Notas', ruta.notas]);
    const bloque = this.contenedor.querySelector<HTMLElement>('[data-bloque="logistica"]')!;
    bloque.hidden = filas.length === 0;
    rellenarDl(bloque.querySelector('dl')!, filas, 'ficha__dato ficha__dato--ancho');
  }

  private pintarIrA(cual: 'inicio' | 'final', destino: Destino, etiqueta: string): void {
    const menu = this.contenedor.querySelector<HTMLDetailsElement>(`.ir-a[data-destino="${cual}"]`)!;
    menu.open = false;
    menu.querySelector('.ir-a__destino')!.textContent = destino.descripcion;
    const ul = menu.querySelector('.ir-a__opciones')!;
    ul.replaceChildren();
    for (const { nombre, url } of enlacesNavegacion(destino.lat, destino.lon, etiqueta)) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.className = 'boton ir-a__opcion';
      a.href = url;
      a.textContent = nombre;
      if (url.startsWith('http')) {
        a.target = '_blank';
        a.rel = 'noopener';
      }
      li.append(a);
      ul.append(li);
    }
  }

  private pintarEnRuta(ruta: Ruta): void {
    const bloque = this.contenedor.querySelector<HTMLElement>('[data-bloque="en-ruta"]')!;
    const ul = bloque.querySelector('.en-ruta')!;
    ul.replaceChildren();
    const sitios = ruta.enRuta ?? [];
    bloque.hidden = sitios.length === 0;
    for (const s of sitios) {
      const datos = this.dep.sitio(s.capa, s.id);
      const generico = datos ? nombreGenerico(s.capa, datos) : s.capa === 'agua' ? 'Fuente' : 'Refugio';
      const li = document.createElement('li');
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'en-ruta__sitio';
      boton.innerHTML = `
        <span class="en-ruta__km"></span>
        <span class="en-ruta__icono" aria-hidden="true"></span>
        <span class="en-ruta__texto"><span class="en-ruta__nombre"></span><span class="en-ruta__tipo"></span></span>`;
      boton.querySelector('.en-ruta__km')!.textContent = `km ${numero(s.km, 1)}`;
      boton.querySelector<HTMLElement>('.en-ruta__icono')!.style.background = COLOR_CAPA[s.capa];
      boton.querySelector('.en-ruta__nombre')!.textContent = datos?.t.name ?? generico;
      boton.querySelector('.en-ruta__tipo')!.textContent = datos?.t.name ? generico : '';
      boton.addEventListener('click', () => this.dep.abrirSitio(s.capa, s.id));
      li.append(boton);
      ul.append(li);
    }
  }

  private marcasPerfil(ruta: Ruta): MarcaPerfil[] {
    return [...this.marcasSitios(ruta), ...this.dep.marcasExtra(ruta)];
  }

  private marcasSitios(ruta: Ruta): MarcaPerfil[] {
    return (ruta.enRuta ?? []).map((s) => ({
      km: s.km,
      color: COLOR_CAPA[s.capa],
      titulo: this.dep.sitio(s.capa, s.id)?.t.name ?? (s.capa === 'agua' ? 'Fuente' : 'Refugio'),
    }));
  }

}

/** Lineal si así se ha marcado o, si no se sabe, si acaba a más de 500 m de donde empieza. */
function esLineal(ruta: Ruta): boolean {
  if (ruta.tipo) return ruta.tipo === 'lineal';
  return distancia(ruta.inicio[0], ruta.inicio[1], ruta.final[0], ruta.final[1]) > 500;
}

function rellenarDl(dl: Element, filas: [string, string][], clase: string): void {
  dl.replaceChildren();
  for (const [nombre, valor] of filas) {
    const grupo = document.createElement('div');
    grupo.className = clase;
    const dt = document.createElement('dt');
    dt.textContent = nombre;
    const dd = document.createElement('dd');
    dd.textContent = valor;
    grupo.append(dt, dd);
    dl.append(grupo);
  }
}

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
