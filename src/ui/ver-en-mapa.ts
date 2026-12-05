import { CAPAS } from '../capas/tipos';
import { muestra, type CapasMontana } from '../map/capas-montana';

/**
 * «Qué ver en el mapa»: un interruptor por capa (pueblos, fuentes, refugios…).
 * Va a la par con las casillas del selector del mapa y la elección se recuerda.
 */
export function construirVerEnMapa(contenedor: HTMLElement, capas: CapasMontana): void {
  const ul = document.createElement('ul');
  ul.className = 'ver-mapa';
  const casillas = CAPAS.map(({ id, nombre }) => {
    const li = document.createElement('li');
    const label = document.createElement('label');
    label.className = 'ver-mapa__opcion';
    const casilla = document.createElement('input');
    casilla.type = 'checkbox';
    casilla.className = 'interruptor';
    casilla.setAttribute('role', 'switch');
    casilla.addEventListener('change', () => capas.fijar(id, casilla.checked));
    const icono = document.createElement('span');
    icono.className = 'ver-mapa__icono';
    icono.innerHTML = muestra(id);
    const texto = document.createElement('span');
    texto.textContent = nombre;
    label.append(icono, texto, casilla);
    li.append(label);
    ul.append(li);
    return { id, casilla };
  });
  const nota = document.createElement('p');
  nota.className = 'ficha__nota';
  nota.textContent = 'Algunas cosas solo salen al acercar el mapa, para que no se llene. Datos de OpenStreetMap.';
  contenedor.replaceChildren(ul, nota);

  const pintar = () => {
    for (const { id, casilla } of casillas) casilla.checked = capas.activa(id);
  };
  capas.alCambiar(pintar);
  pintar();
}
