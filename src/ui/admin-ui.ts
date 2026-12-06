import { borrarFotosDe, cambiarCodigo, ESPACIO_GRATIS_BYTES, espacio, listarMiembros, quitarMiembro } from '../grupo/admin';
import { numero } from './formato';

/**
 * «Administrar el grupo» (solo el administrador): espacio usado, la gente del grupo con
 * cuántas fotos ha subido (borrar sus fotos o quitarla) y cambiar el código del grupo.
 */
export function construirAdmin(alCambiarFotos: () => void): HTMLElement {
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
      <h3 class="ficha__subtitulo">Código del grupo</h3>
      <p class="ficha__nota">Si lo cambias, quien entre a partir de ahora necesitará el nuevo. Los que ya están siguen dentro.</p>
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

  const cargar = async () => {
    try {
      const [e, miembros] = await Promise.all([espacio(), listarMiembros()]);
      const pct = Math.min(100, (e.bytes / ESPACIO_GRATIS_BYTES) * 100);
      textoEspacio.textContent = `${numero(e.fotos)} fotos · ${numero(e.bytes / 1024 ** 2)} MB de ${numero(ESPACIO_GRATIS_BYTES / 1024 ** 2)} MB gratis (${numero(pct)} %)`;
      barra.style.width = `${pct}%`;
      lista.replaceChildren(
        ...miembros.map((m) => {
          const li = document.createElement('li');
          li.className = 'admin__miembro';
          const nombre = document.createElement('span');
          nombre.className = 'admin__nombre';
          nombre.textContent = `${m.nombre}${m.admin ? ' (tú, administrador)' : ''}`;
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
            acciones.append(
              boton('Quitar del grupo', async () => {
                if (!confirm(`¿Quitar a ${m.nombre} del grupo? Dejará de ver y subir fotos (las suyas se quedan).`)) return;
                await quitarMiembro(m.id);
                await cargar();
              }),
            );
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
    if (caja.open) void cargar();
  });

  const form = q<HTMLFormElement>('.admin__codigo');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector('input')!;
    const error = form.querySelector('.cuenta__error')!;
    try {
      await cambiarCodigo(input.value);
      error.textContent = 'Código cambiado.';
      input.value = '';
    } catch (err) {
      error.textContent = (err as Error).message;
    }
  });
  return caja;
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
