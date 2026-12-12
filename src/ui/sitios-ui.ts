import L from 'leaflet';
import { nombreGenerico } from '../capas/descripcion';
import { CAPAS, type IdCapa, type Sitio } from '../capas/tipos';
import type { Cuenta } from '../grupo/cuenta';
import type { SitiosAMano } from '../grupo/sitios-a-mano';
import { mostrarAviso } from './avisos';

/**
 * Cambiar el mapa a mano (CLAUDE.md 6.9, pedido el 12 dic 2026): añadir un refugio, una
 * fuente, un pueblo… que no sale; marcar uno como «ya no está»; o cambiarle el nombre.
 * Lo hace cualquiera del grupo con su cuenta, también sin cobertura.
 */

export interface DependenciasSitiosUi {
  mapa: L.Map;
  cuenta: Cuenta;
  sitios: SitiosAMano;
  /** Sin cuenta del grupo: abre «Mi cuenta y fotos». */
  pedirCuenta: () => void;
  /** En el móvil, cierra el menú para poder tocar el mapa. */
  dejarVerMapa: () => void;
  /** Al elegir una capa en el formulario, que se vea en el mapa. */
  encenderCapa: (capa: IdCapa) => void;
}

export class SitiosUi {
  private aviso: HTMLElement;
  private cancelarEleccion: (() => void) | null = null;

  constructor(private readonly dep: DependenciasSitiosUi) {
    this.aviso = document.createElement('div');
    this.aviso.className = 'elegir-sitio';
    this.aviso.hidden = true;
    this.aviso.setAttribute('role', 'status');
    this.aviso.innerHTML = `
      <span>Toca el mapa donde está</span>
      <button type="button" class="boton boton--pequeno">Cancelar</button>`;
    this.aviso.querySelector('button')!.addEventListener('click', () => this.cancelarEleccion?.());
    document.getElementById('app')!.append(this.aviso);
  }

  private puede(): boolean {
    if (this.dep.cuenta.estado === 'dentro') return true;
    mostrarAviso('Para cambiar el mapa, entra en tu cuenta del grupo.');
    this.dep.pedirCuenta();
    return false;
  }

  /**
   * «Añadir algo al mapa». Con posición (GPS en plena ruta) va directo al formulario;
   * si no, se toca el mapa donde está.
   */
  anadir(donde?: L.LatLng): void {
    if (!this.puede()) return;
    if (donde) {
      this.formulario(donde);
      return;
    }
    this.dep.dejarVerMapa();
    const { mapa } = this.dep;
    const alTocar = (e: L.LeafletMouseEvent) => {
      fin();
      this.formulario(e.latlng);
    };
    const fin = () => {
      mapa.off('click', alTocar);
      this.aviso.hidden = true;
      document.body.classList.remove('eligiendo-sitio');
      this.cancelarEleccion = null;
    };
    this.cancelarEleccion = fin;
    this.aviso.hidden = false;
    document.body.classList.add('eligiendo-sitio');
    mapa.on('click', alTocar);
  }

  /** Botones del popup de cualquier cosa del mapa: «Cambiar nombre» y «Ya no está». */
  acciones(capa: IdCapa, sitio: Sitio): HTMLElement {
    const div = document.createElement('div');
    div.className = 'popup-sitio__acciones';
    const nombre = sitio.t.name ?? nombreGenerico(capa, sitio);
    const boton = (texto: string, fn: () => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'boton boton--pequeno';
      b.textContent = texto;
      b.addEventListener('click', fn);
      return b;
    };
    div.append(
      boton('Cambiar nombre', () => {
        if (!this.puede()) return;
        const nuevo = prompt(`Nuevo nombre para «${nombre}»:`, sitio.t.name ?? '')?.trim();
        if (!nuevo || nuevo === sitio.t.name) return;
        this.dep.mapa.closePopup();
        void this.guardar({ capa, accion: 'renombrado', lat: sitio.lat, lon: sitio.lon, nombre: nuevo, sitio: sitio.id });
      }),
      boton('Ya no está', () => {
        if (!this.puede()) return;
        if (!confirm(`¿Quitar «${nombre}» del mapa? Desaparece para todo el grupo. El administrador lo puede deshacer.`)) return;
        this.dep.mapa.closePopup();
        void this.guardar({ capa, accion: 'quitado', lat: sitio.lat, lon: sitio.lon, nombre: sitio.t.name ?? null, sitio: sitio.id });
      }),
    );
    return div;
  }

  private async guardar(c: {
    capa: IdCapa;
    accion: 'anadido' | 'quitado' | 'renombrado';
    lat: number;
    lon: number;
    nombre: string | null;
    sitio: string | null;
  }): Promise<void> {
    await this.dep.sitios.guardar({ ...c, autor: this.dep.cuenta.id, autor_nombre: this.dep.cuenta.nombre });
    const pendiente = this.dep.sitios.cambios().some((x) => x.pendiente);
    mostrarAviso(pendiente ? 'Guardado en el móvil. Se subirá cuando haya cobertura.' : 'Hecho. Ya lo ve todo el grupo.');
  }

  /** ¿Qué hay aquí? Tipo y nombre. */
  private formulario(donde: L.LatLng): void {
    const dialogo = document.createElement('div');
    dialogo.className = 'fotos-dialogo';
    dialogo.setAttribute('role', 'dialog');
    dialogo.setAttribute('aria-modal', 'true');
    dialogo.setAttribute('aria-label', 'Añadir al mapa');
    dialogo.innerHTML = `
      <form class="fotos-dialogo__caja sitio-nuevo">
        <h3 class="ficha__subtitulo">¿Qué hay aquí?</h3>
        <div class="sitio-nuevo__tipos" role="radiogroup" aria-label="Qué es"></div>
        <label class="cuenta__campo"><span>Nombre (si lo tiene)</span><input name="nombre" type="text" autocomplete="off" /></label>
        <div class="fotos-dialogo__botones">
          <button type="button" class="boton" data-accion="cancelar">Cancelar</button>
          <button type="submit" class="boton boton--principal">Añadir</button>
        </div>
      </form>`;
    const tipos = dialogo.querySelector('.sitio-nuevo__tipos')!;
    for (const { id, nombre } of CAPAS) {
      const label = document.createElement('label');
      label.className = 'sitio-nuevo__tipo';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'capa';
      radio.value = id;
      radio.checked = id === 'refugios';
      const texto = document.createElement('span');
      texto.textContent = nombre;
      label.append(radio, texto);
      tipos.append(label);
    }
    const cerrar = () => dialogo.remove();
    dialogo.querySelector('[data-accion="cancelar"]')!.addEventListener('click', cerrar);
    dialogo.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const datos = new FormData(e.target as HTMLFormElement);
      const capa = datos.get('capa') as IdCapa;
      const nombre = String(datos.get('nombre') ?? '').trim() || null;
      if (capa === 'pueblos' && !nombre) {
        mostrarAviso('Un pueblo necesita nombre.');
        return;
      }
      cerrar();
      this.dep.encenderCapa(capa);
      void this.guardar({ capa, accion: 'anadido', lat: donde.lat, lon: donde.lng, nombre, sitio: null });
    });
    document.body.append(dialogo);
    dialogo.querySelector<HTMLInputElement>('input[name="nombre"]')!.focus();
  }
}
