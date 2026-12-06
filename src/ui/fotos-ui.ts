import type { Cuenta } from '../grupo/cuenta';
import { leerExif } from '../fotos/exif';
import type { Foto, Fotos } from '../fotos/fotos';
import { situarFoto, type Situacion } from '../fotos/situar';
import type { Ruta } from '../store/tipos';
import { fecha as formatoFecha, numero } from './formato';
import { Perfil, type MarcaPerfil } from './perfil';
import { enKm, puntosPerfil } from './perfil-datos';

/**
 * «Fotos» en la ficha de la ruta: las fotos del grupo ordenadas por km, filtros por
 * año y «Mías», subir las que cada uno elige y verlas en grande. Solo con la cuenta
 * del grupo; las fotos son privadas.
 */

export interface DependenciasFotos {
  cuenta: Cuenta;
  fotos: Fotos;
  /** Abre el menú en «Mi cuenta». */
  abrirCuenta: () => void;
  /** Lleva el mapa al sitio de una foto. */
  verEnMapa: (lat: number, lon: number) => void;
  /** Las fotos de la ruta han cambiado (para las marcas del perfil). */
  alCambiar: () => void;
}

const COLOR_FOTO = '#495057';

export class FotosRuta {
  private ruta: Ruta | null = null;
  private lista: Foto[] = [];
  private filtroAnio: number | null = null;
  private soloMias = false;
  private cargando = false;
  private error: string | null = null;
  private estadoSubida = '';
  private visor: HTMLElement | null = null;

  constructor(
    private readonly contenedor: HTMLElement,
    private readonly dep: DependenciasFotos,
  ) {
    dep.cuenta.alCambiar(() => {
      this.lista = [];
      void this.cargar();
    });
  }

  mostrar(ruta: Ruta): void {
    if (this.ruta?.id === ruta.id) return;
    this.ruta = ruta;
    this.lista = [];
    this.filtroAnio = null;
    this.soloMias = false;
    void this.cargar();
  }

  /** Marcas para el perfil de altitud: una por foto situada en la ruta. */
  marcas(ruta: Ruta): MarcaPerfil[] {
    if (this.ruta?.id !== ruta.id) return [];
    return this.lista
      .filter((f) => f.km !== null)
      .map((f) => ({ km: f.km!, color: COLOR_FOTO, titulo: `Foto de ${f.autorNombre || 'alguien del grupo'}` }));
  }

  async cargar(): Promise<void> {
    const ruta = this.ruta;
    if (!ruta) return;
    if (this.dep.cuenta.estado !== 'dentro') {
      this.pintar();
      return;
    }
    this.cargando = true;
    this.error = null;
    this.pintar();
    try {
      const lista = await this.dep.fotos.listar(ruta.id);
      if (this.ruta !== ruta) return;
      this.lista = lista;
    } catch (e) {
      this.error = navigator.onLine ? (e as Error).message : 'Sin conexión: las fotos se ven cuando haya cobertura.';
    } finally {
      this.cargando = false;
    }
    this.pintar();
    this.dep.alCambiar();
  }

  private visibles(): Foto[] {
    return this.lista.filter(
      (f) => (this.filtroAnio === null || anio(f) === this.filtroAnio) && (!this.soloMias || f.autor === this.dep.cuenta.id),
    );
  }

  private pintar(): void {
    const c = this.contenedor;
    const estado = this.dep.cuenta.estado;
    c.hidden = estado === 'sin-configurar' || !this.ruta;
    if (c.hidden) return;
    c.replaceChildren();
    const titulo = document.createElement('h3');
    titulo.className = 'ficha__subtitulo';
    titulo.textContent = this.lista.length ? `Fotos (${numero(this.lista.length)})` : 'Fotos';
    c.append(titulo);

    if (estado !== 'dentro') {
      const sinCodigo = estado === 'sin-codigo';
      const p = nota(
        sinCodigo
          ? this.dep.cuenta.codigoCambiado
            ? 'El código del grupo ha cambiado. Pon el nuevo para volver a ver las fotos.'
            : 'Falta el código del grupo para ver las fotos.'
          : 'Las fotos del grupo son privadas. Entra con tu cuenta para verlas y subir las tuyas.',
      );
      const b = boton(sinCodigo ? 'Poner el código' : 'Entrar', () => this.dep.abrirCuenta());
      c.append(p, b);
      return;
    }

    // Filtros: años y «Mías».
    const anios = [...new Set(this.lista.map(anio).filter((a): a is number => a !== null))].sort();
    if (anios.length > 1 || this.lista.some((f) => f.autor === this.dep.cuenta.id)) {
      const filtros = document.createElement('div');
      filtros.className = 'fotos__filtros';
      const chip = (texto: string, activo: boolean, alPulsar: () => void) => {
        const b = boton(texto, alPulsar, 'boton--pequeno fotos__chip');
        b.setAttribute('aria-pressed', String(activo));
        filtros.append(b);
      };
      chip('Todas', this.filtroAnio === null && !this.soloMias, () => {
        this.filtroAnio = null;
        this.soloMias = false;
        this.pintar();
      });
      for (const a of anios) {
        chip(String(a), this.filtroAnio === a, () => {
          this.filtroAnio = this.filtroAnio === a ? null : a;
          this.pintar();
        });
      }
      chip('Mías', this.soloMias, () => {
        this.soloMias = !this.soloMias;
        this.pintar();
      });
      c.append(filtros);
    }

    if (this.cargando && !this.lista.length) c.append(nota('Cargando fotos…'));
    if (this.error) c.append(nota(this.error));
    const visibles = this.visibles();
    if (!this.cargando && !this.error && !this.lista.length) {
      c.append(nota('Aún no hay fotos de esta ruta. Sube las que más te gusten.'));
    }
    if (visibles.length) c.append(this.tira(visibles));

    // Subir: cada uno elige las suyas.
    const subir = document.createElement('label');
    subir.className = 'boton fotos__subir';
    subir.textContent = 'Subir fotos';
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    input.className = 'fotos__archivo';
    input.addEventListener('change', () => {
      const archivos = [...(input.files ?? [])];
      input.value = '';
      if (archivos.length) void this.subir(archivos);
    });
    subir.append(input);
    c.append(subir);
    if (this.estadoSubida) {
      const p = nota(this.estadoSubida);
      p.setAttribute('role', 'status');
      c.append(p);
    }
  }

  private tira(fotos: Foto[]): HTMLElement {
    const ul = document.createElement('ul');
    ul.className = 'fotos__tira';
    const imgs: [HTMLImageElement, string][] = [];
    fotos.forEach((f, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fotos__mini';
      b.setAttribute('aria-label', `Ver foto ${f.km !== null ? `del km ${numero(f.km, 1)}` : 'fuera de la ruta'} de ${f.autorNombre}`);
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      imgs.push([img, f.miniatura]);
      const km = document.createElement('span');
      km.className = 'fotos__km';
      km.textContent = f.km !== null ? `km ${numero(f.km, 1)}` : 'fuera';
      b.append(img, km);
      b.addEventListener('click', () => void this.abrirVisor(fotos, i));
      li.append(b);
      ul.append(li);
    });
    void this.dep.fotos.direcciones(imgs.map(([, r]) => r)).then((urls) => {
      for (const [img, r] of imgs) if (urls.has(r)) img.src = urls.get(r)!;
    });
    return ul;
  }

  // ---------- Subir ----------

  private async subir(archivos: File[]): Promise<void> {
    const ruta = this.ruta;
    const autor = this.dep.cuenta.id;
    if (!ruta || !autor) return;
    const puntos = puntosPerfil(ruta);
    let hechas = 0;
    let fallos = 0;
    for (const [i, archivo] of archivos.entries()) {
      this.estadoSubida = `Subiendo ${i + 1} de ${archivos.length}…`;
      this.pintar();
      const datos = leerExif(await archivo.slice(0, 256 * 1024).arrayBuffer());
      let sitio: Situacion | null = situarFoto(ruta, puntos, datos);
      if (!sitio) sitio = await this.colocarAMano(ruta, archivo);
      if (!sitio) continue; // la ha saltado
      try {
        await this.dep.fotos.subir(archivo, ruta.id, autor, sitio, datos.fecha);
        hechas++;
      } catch (e) {
        fallos++;
        this.estadoSubida = (e as Error).message;
      }
    }
    this.estadoSubida =
      fallos > 0
        ? `Subidas ${hechas}; ${fallos} no se han podido subir. ${navigator.onLine ? '' : 'Sin conexión.'}`
        : hechas > 0
          ? `${hechas === 1 ? 'Foto subida' : `${hechas} fotos subidas`}.`
          : '';
    await this.cargar();
  }

  /** La foto no dice dónde se hizo: se elige el sitio en el perfil de altitud. */
  private colocarAMano(ruta: Ruta, archivo: File): Promise<Situacion | null> {
    return new Promise((resolver) => {
      const dialogo = document.createElement('div');
      dialogo.className = 'fotos-dialogo';
      dialogo.setAttribute('role', 'dialog');
      dialogo.setAttribute('aria-modal', 'true');
      dialogo.setAttribute('aria-label', '¿Dónde se hizo esta foto?');
      const url = URL.createObjectURL(archivo);
      dialogo.innerHTML = `
        <div class="fotos-dialogo__caja">
          <h3 class="ficha__subtitulo">¿Dónde se hizo esta foto?</h3>
          <img class="fotos-dialogo__foto" alt="" />
          <p class="ficha__nota">La foto no lo dice. Pasa el dedo por la gráfica hasta el sitio y pulsa «Ponerla aquí».</p>
          <div class="fotos-dialogo__perfil"></div>
          <p class="fotos-dialogo__km" aria-live="polite"></p>
          <div class="fotos-dialogo__botones">
            <button type="button" class="boton" data-accion="saltar">Saltar esta</button>
            <button type="button" class="boton boton--principal" data-accion="poner" disabled>Ponerla aquí</button>
          </div>
        </div>`;
      dialogo.querySelector<HTMLImageElement>('.fotos-dialogo__foto')!.src = url;
      document.body.append(dialogo);
      const poner = dialogo.querySelector<HTMLButtonElement>('[data-accion="poner"]')!;
      const textoKm = dialogo.querySelector('.fotos-dialogo__km')!;
      const perfil = new Perfil(
        dialogo.querySelector('.fotos-dialogo__perfil')!,
        () => {
          const km = perfil.kmElegido;
          poner.disabled = km === null;
          textoKm.textContent = km === null ? '' : `km ${numero(km, 1)}`;
        },
        true,
      );
      perfil.mostrar(ruta);
      const puntos = puntosPerfil(ruta);
      const cerrar = (s: Situacion | null) => {
        URL.revokeObjectURL(url);
        dialogo.remove();
        resolver(s);
      };
      dialogo.querySelector('[data-accion="saltar"]')!.addEventListener('click', () => cerrar(null));
      poner.addEventListener('click', () => {
        const km = perfil.kmElegido;
        if (km === null) return;
        const p = enKm(puntos, km);
        cerrar({ km: p.km, lat: p.lat, lon: p.lon, como: 'mano' });
      });
    });
  }

  // ---------- Ver en grande ----------

  private async abrirVisor(fotos: Foto[], inicio: number): Promise<void> {
    this.visor?.remove();
    const visor = document.createElement('div');
    visor.className = 'visor';
    visor.setAttribute('role', 'dialog');
    visor.setAttribute('aria-modal', 'true');
    visor.setAttribute('aria-label', 'Foto');
    visor.innerHTML = `
      <button type="button" class="visor__cerrar" aria-label="Cerrar la foto">×</button>
      <img class="visor__foto" alt="" />
      <button type="button" class="visor__flecha visor__flecha--ant" aria-label="Foto anterior">‹</button>
      <button type="button" class="visor__flecha visor__flecha--sig" aria-label="Foto siguiente">›</button>
      <div class="visor__pie">
        <p class="visor__texto"></p>
        <div class="visor__botones">
          <button type="button" class="boton boton--pequeno" data-accion="mapa">Ver en el mapa</button>
          <button type="button" class="boton boton--pequeno boton--peligro" data-accion="borrar">Borrar</button>
        </div>
      </div>`;
    document.body.append(visor);
    this.visor = visor;
    const img = visor.querySelector<HTMLImageElement>('.visor__foto')!;
    const texto = visor.querySelector('.visor__texto')!;
    const borrar = visor.querySelector<HTMLButtonElement>('[data-accion="borrar"]')!;
    const mapa = visor.querySelector<HTMLButtonElement>('[data-accion="mapa"]')!;
    let i = inicio;

    const cerrar = () => {
      visor.remove();
      this.visor = null;
      document.removeEventListener('keydown', teclas);
    };
    const ir = async (n: number) => {
      i = (n + fotos.length) % fotos.length;
      const f = fotos[i];
      const partes: string[] = [];
      if (f.km !== null && this.ruta) {
        partes.push(`km ${numero(f.km, 1)} · ${numero(enKm(puntosPerfil(this.ruta), f.km).ele)} m`);
      } else partes.push('Fuera de la ruta');
      if (f.fecha) partes.push(formatoFecha(f.fecha));
      if (f.autorNombre) partes.push(f.autorNombre);
      texto.textContent = partes.join(' · ');
      borrar.hidden = !(f.autor === this.dep.cuenta.id || this.dep.cuenta.admin);
      mapa.hidden = f.lat === null || f.lon === null;
      img.removeAttribute('src');
      const urls = await this.dep.fotos.direcciones([f.archivo]);
      if (fotos[i] === f) img.src = urls.get(f.archivo) ?? '';
    };
    const teclas = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrar();
      if (e.key === 'ArrowLeft') void ir(i - 1);
      if (e.key === 'ArrowRight') void ir(i + 1);
    };
    document.addEventListener('keydown', teclas);
    visor.querySelector('.visor__cerrar')!.addEventListener('click', cerrar);
    const ant = visor.querySelector<HTMLButtonElement>('.visor__flecha--ant')!;
    const sig = visor.querySelector<HTMLButtonElement>('.visor__flecha--sig')!;
    ant.hidden = sig.hidden = fotos.length < 2;
    ant.addEventListener('click', () => void ir(i - 1));
    sig.addEventListener('click', () => void ir(i + 1));
    mapa.addEventListener('click', () => {
      const f = fotos[i];
      cerrar();
      if (f.lat !== null && f.lon !== null) this.dep.verEnMapa(f.lat, f.lon);
    });
    borrar.addEventListener('click', async () => {
      const f = fotos[i];
      const deOtro = f.autor !== this.dep.cuenta.id;
      if (!confirm(deOtro ? `¿Borrar esta foto de ${f.autorNombre}? No se puede deshacer.` : '¿Borrar esta foto? No se puede deshacer.')) return;
      try {
        await this.dep.fotos.borrar(f);
        cerrar();
        await this.cargar();
      } catch (e) {
        alert((e as Error).message);
      }
    });
    await ir(inicio);
  }
}

function anio(f: Foto): number | null {
  const d = f.fecha ?? f.creada;
  return d ? new Date(d).getFullYear() : null;
}

function nota(texto: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = 'ficha__nota';
  p.textContent = texto;
  return p;
}

function boton(texto: string, alPulsar: () => void, clase = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `boton ${clase}`.trim();
  b.textContent = texto;
  b.addEventListener('click', alPulsar);
  return b;
}
