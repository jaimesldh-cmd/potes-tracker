/** Avisos discretos que aparecen unos segundos y se van solos. */

const DURACION_MS = 6000;

export function mostrarAviso(texto: string): void {
  const contenedor = document.getElementById('avisos');
  if (!contenedor) return;

  // No repetir el mismo aviso si ya está en pantalla.
  for (const existente of contenedor.children) {
    if (existente.textContent === texto) return;
  }

  const aviso = document.createElement('div');
  aviso.className = 'aviso';
  aviso.textContent = texto;
  contenedor.append(aviso);

  const quitar = () => {
    aviso.classList.add('aviso--saliendo');
    setTimeout(() => aviso.remove(), 300);
  };
  aviso.addEventListener('click', quitar);
  setTimeout(quitar, DURACION_MS);
}
