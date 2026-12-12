import { CAPAS } from '../capas/tipos';
import { muestra, type CapasMontana } from '../map/capas-montana';

/**
 * «Qué ver en el mapa»: un interruptor por capa (pueblos, fuentes, refugios…).
 * La elección se recuerda.
 */
export function construirVerEnMapa(contenedor: HTMLElement, capas: CapasMontana, anadir: () => void): void {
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
  // El mapa sale de internet: lo que ve el grupo en el monte manda (CLAUDE.md 6.9).
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'boton ver-mapa__anadir';
  boton.textContent = '＋ Añadir algo al mapa';
  boton.addEventListener('click', anadir);
  const ayuda = document.createElement('p');
  ayuda.className = 'ficha__nota';
  ayuda.textContent = 'Si algo ha cambiado o ya no está, tócalo en el mapa: «Cambiar nombre» o «Ya no está».';
  contenedor.replaceChildren(ul, nota, boton, ayuda);

  const pintar = () => {
    for (const { id, casilla } of casillas) casilla.checked = capas.activa(id);
  };
  capas.alCambiar(pintar);
  pintar();
}
