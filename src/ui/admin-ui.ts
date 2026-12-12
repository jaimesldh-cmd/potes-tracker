import { borrarFotosDe, cambiarCodigo, ESPACIO_GRATIS_BYTES, espacio, listarMiembros, quitarMiembro } from '../grupo/admin';
import type { Ruta } from '../store/tipos';
import { CAPAS } from '../capas/tipos';
import type { CambioSitio } from '../grupo/sitios-a-mano';
import { fecha, numero } from './formato';

/** Las rutas que ha quitado el administrador, para recuperarlas. */
export interface RutasQuitadasAdmin {
  quitadas: () => Ruta[];
  recuperar: (id: string) => Promise<void>;
  /** Lo que el grupo ha cambiado en el mapa a mano (CLAUDE.md 6.9). */
  cambiosMapa: () => CambioSitio[];
  deshacerCambio: (id: string) => Promise<void>;
}

const ACCIONES: Record<CambioSitio['accion'], string> = {
  anadido: 'Añadido',
  quitado: 'Quitado',
  renombrado: 'Nombre cambiado a',
};

/** «Refugio añadido: Cabaña de Pido · Ana · 12 dic 2026». */
function textoCambio(c: CambioSitio): string {
  const tipo = CAPAS.find((x) => x.id === c.capa)?.nombre ?? c.capa;
  const que = `${tipo} · ${ACCIONES[c.accion]}${c.nombre ? ` «${c.nombre}»` : ''}`;
  return `${que} · ${c.autor_nombre ?? 'alguien'} · ${fecha(c.cuando)}${c.pendiente ? ' (sin subir)' : ''}`;
}

/**
 * «Administrar el grupo» (solo el administrador): espacio usado, la gente del grupo con
 * cuántas fotos ha subido (borrar sus fotos o quitarla) y cambiar el código del grupo.
 */
export function construirAdmin(alCambiarFotos: () => void, rutas: RutasQuitadasAdmin): HTMLElement {
  const caja = document.createElement('details');
  caja.className = 'admin';
  caja.innerHTML = `
    <summary class="boton admin__abrir">Administrar el grupo</summary>
    <div class="admin__cuerpo">
      <h3 class="ficha__subtitulo">Espacio</h3>
      <p class="admin__espacio">Cargando…</p>
      <div class="seguimiento__barra admin__barra"><span></span></div>
      <h3 class="ficha__subtitulo">Gente del grupo</h3>
      <ul class="admin__miembros"></ul>
      <h3 class="ficha__subtitulo">Rutas quitadas</h3>
      <p class="ficha__nota">Para quitar una ruta, en la lista de rutas arrástrala hacia la izquierda y pulsa «Quitar». Desaparece para todos; aquí se puede recuperar.</p>
      <ul class="admin__miembros admin__quitadas"></ul>
      <h3 class="ficha__subtitulo">Cambios en el mapa</h3>
      <p class="ficha__nota">Lo que el grupo ha añadido, quitado o renombrado a mano. «Deshacer» lo deja como estaba.</p>
      <ul class="admin__miembros admin__cambios"></ul>
      <h3 class="ficha__subtitulo">Código del grupo</h3>
      <p class="ficha__nota">Si lo cambias, <strong>todos menos tú se quedan fuera</strong> y tienen que poner el código nuevo para volver (sus fotos se quedan). Sirve también para que no vuelva alguien a quien has quitado.</p>
      <form class="admin__codigo cuenta__formulario">
        <label class="cuenta__campo"><span>Código nuevo</span><input name="codigo" type="text" autocomplete="off" autocapitalize="off" /></label>
        <p class="cuenta__error" role="alert"></p>
        <button type="submit" class="boton">Cambiar el código</button>
      </form>
    </div>`;

  const q = <T extends HTMLElement>(s: string) => caja.querySelector<T>(s)!;
  const textoEspacio = q('.admin__espacio');
  const barra = q<HTMLElement>('.admin__barra span');
  const lista = q('.admin__miembros');
  const listaQuitadas = q('.admin__quitadas');
  const listaCambios = q('.admin__cambios');
  const pintarCambios = () => {
    const cambios = [...rutas.cambiosMapa()].reverse();
    if (!cambios.length) {
      const li = document.createElement('li');
      li.className = 'admin__miembro';
      li.textContent = 'Ninguno.';
      listaCambios.replaceChildren(li);
      return;
    }
    listaCambios.replaceChildren(
      ...cambios.map((c) => {
        const li = document.createElement('li');
        li.className = 'admin__miembro';
        const texto = document.createElement('span');
        texto.className = 'admin__nombre';
        texto.textContent = textoCambio(c);
        const acciones = document.createElement('div');
        acciones.className = 'admin__acciones';
        acciones.append(
          boton('Deshacer', async () => {
            await rutas.deshacerCambio(c.id);
            pintarCambios();
          }),
        );
        li.append(texto, acciones);
        return li;
      }),
    );
  };
  const pintarQuitadas = () => {
    const quitadas = rutas.quitadas();
    if (!quitadas.length) {
      const li = document.createElement('li');
      li.className = 'admin__miembro';
      li.textContent = 'Ninguna.';
      listaQuitadas.replaceChildren(li);
      return;
    }
    listaQuitadas.replaceChildren(
      ...quitadas.map((r) => {
        const li = document.createElement('li');
        li.className = 'admin__miembro';
        const nombre = document.createElement('span');
        nombre.className = 'admin__nombre';
        nombre.textContent = r.nombre;
        const acciones = document.createElement('div');
        acciones.className = 'admin__acciones';
        acciones.append(
          boton('Recuperar', async () => {
            await rutas.recuperar(r.id);
            pintarQuitadas();
          }),
        );
        li.append(nombre, acciones);
        return li;
      }),
    );
  };

  const cargar = async () => {
    try {
      const [e, miembros] = await Promise.all([espacio(), listarMiembros()]);
      const pct = Math.min(100, (e.bytes / ESPACIO_GRATIS_BYTES) * 100);
      textoEspacio.textContent = `${numero(e.fotos)} fotos · ${tamano(e.bytes)} de ${tamano(ESPACIO_GRATIS_BYTES)} gratis (${numero(pct, pct < 10 ? 1 : 0)} %)`;
      barra.style.width = `${pct}%`;
      lista.replaceChildren(
        ...miembros.map((m) => {
          const li = document.createElement('li');
          li.className = 'admin__miembro';
          const nombre = document.createElement('span');
          nombre.className = 'admin__nombre';
          nombre.textContent = `${m.nombre}${m.admin ? ' (tú, administrador)' : m.dentro ? '' : ' (fuera: falta el código nuevo)'}`;
          const fotos = document.createElement('span');
          fotos.className = 'admin__fotos';
          fotos.textContent = `${numero(m.fotos)} fotos`;
          li.append(nombre, fotos);
          if (!m.admin) {
            const acciones = document.createElement('div');
            acciones.className = 'admin__acciones';
            if (m.fotos > 0) {
              acciones.append(
                boton(`Borrar sus ${numero(m.fotos)} fotos`, async () => {
                  if (!confirm(`¿Borrar las ${m.fotos} fotos de ${m.nombre}? No se puede deshacer.`)) return;
                  await borrarFotosDe(m.id);
                  alCambiarFotos();
                  await cargar();
                }),
              );
            }
            if (m.dentro) {
              acciones.append(
                boton('Quitar del grupo', async () => {
                  if (!confirm(`¿Quitar a ${m.nombre} del grupo? Dejará de ver y subir fotos (las suyas se quedan). Si tiene el código podrá volver: para que no vuelva, cambia también el código.`)) return;
                  await quitarMiembro(m.id);
                  await cargar();
                }),
              );
            }
            li.append(acciones);
          }
          return li;
        }),
      );
    } catch (err) {
      textoEspacio.textContent = (err as Error).message;
    }
  };

  caja.addEventListener('toggle', () => {
    if (caja.open) {
      pintarQuitadas();
      pintarCambios();
      void cargar();
    }
  });

  const form = q<HTMLFormElement>('.admin__codigo');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector('input')!;
    const error = form.querySelector('.cuenta__error')!;
    if (input.value.trim().length >= 4 && !confirm('¿Cambiar el código? Todos menos tú se quedarán fuera hasta que pongan el código nuevo.')) return;
    try {
      await cambiarCodigo(input.value);
      error.textContent = 'Código cambiado. Pásale el nuevo al grupo.';
      input.value = '';
      await cargar();
    } catch (err) {
      error.textContent = (err as Error).message;
    }
  });
  return caja;
}

/** 3 MB, 250 MB, 1 GB, 1,4 GB. */
function tamano(bytes: number): string {
  const mb = bytes / 1024 ** 2;
  if (mb < 1024) return `${numero(mb, mb > 0 && mb < 10 ? 1 : 0)} MB`;
  const gb = mb / 1024;
  return `${numero(gb, Number.isInteger(gb) ? 0 : 1)} GB`;
}

function boton(texto: string, alPulsar: () => Promise<void>): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'boton boton--pequeno';
  b.textContent = texto;
  b.addEventListener('click', async () => {
    b.disabled = true;
    try {
      await alPulsar();
    } catch (err) {
      alert((err as Error).message);
    } finally {
      b.disabled = false;
    }
  });
  return b;
}
