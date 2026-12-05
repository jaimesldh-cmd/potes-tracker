// Primero los estilos de Leaflet, para que los nuestros los puedan ajustar.
import 'leaflet/dist/leaflet.css';
import './estilos.css';
import { crearMapa } from './map/mapa';
import { crearPanel } from './ui/panel';

const { mapa } = crearMapa(document.getElementById('mapa')!);
crearPanel(document.getElementById('panel')!, () => mapa.invalidateSize());

// Para las pruebas automáticas y para depurar desde la consola.
declare global {
  interface Window {
    potesTracker?: { mapa: typeof mapa };
  }
}
window.potesTracker = { mapa };
