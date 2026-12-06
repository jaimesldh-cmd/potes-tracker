import type { MapaApp } from '../map/mapa';

/**
 * «Tipo de mapa» en el menú: elegir el mapa de fondo (satélite, topográfico…).
 * Debajo, los créditos del mapa que se ve, que las licencias obligan a mostrar.
 */
export function construirTipoMapa(contenedor: HTMLElement, mapas: MapaApp): void {
  const ul = document.createElement('ul');
  ul.className = 'tipo-mapa';
  const radios = mapas.capas.map(({ id, nombre }) => {
    const li = document.createElement('li');
    const label = document.createElement('label');
    label.className = 'tipo-mapa__opcion';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'tipo-mapa';
    radio.value = id;
    radio.addEventListener('change', () => radio.checked && mapas.elegir(id));
    const texto = document.createElement('span');
    texto.textContent = nombre;
    label.append(radio, texto);
    li.append(label);
    ul.append(li);
    return radio;
  });

  const creditos = document.createElement('p');
  creditos.className = 'ficha__nota tipo-mapa__creditos';
  contenedor.replaceChildren(ul, creditos);

  const pintar = () => {
    const actual = mapas.actual();
    for (const r of radios) r.checked = r.value === actual.id;
    // Los textos de atribución son nuestros (capas-base.ts), con enlaces.
    creditos.innerHTML = `Créditos del mapa: ${actual.capa.getAttribution?.() ?? ''}. Pueblos, fuentes y demás: © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">colaboradores de OpenStreetMap</a>. Mapa hecho con <a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>.`;
  };
  mapas.alCambiar(pintar);
  pintar();
}
