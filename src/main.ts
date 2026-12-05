// Primero los estilos de Leaflet, para que los nuestros los puedan ajustar.
import 'leaflet/dist/leaflet.css';
import './estilos.css';
import L from 'leaflet';
import { HOTEL } from './config';
import { crearMapa } from './map/mapa';
import { dibujarRutas, encuadrar, type RutaDibujada } from './map/rutas';
import { RutasDelProyecto } from './store/route-store';
import { mostrarAviso } from './ui/avisos';
import { pintarErrorRutas, pintarListaRutas } from './ui/lista-rutas';
import { crearPanel } from './ui/panel';

const { mapa } = crearMapa(document.getElementById('mapa')!);
const panel = crearPanel(document.getElementById('panel')!, () => mapa.invalidateSize());
const store = new RutasDelProyecto();

let dibujadas: RutaDibujada[] = [];

store
  .listar()
  .then((rutas) => {
    dibujadas = dibujarRutas(mapa, rutas);
    encuadrar(
      mapa,
      dibujadas.map((d) => d.limites),
      L.latLng(HOTEL.lat, HOTEL.lon),
    );
    pintarListaRutas(panel.seccionRutas, rutas, (ruta) => {
      const d = dibujadas.find((x) => x.ruta.id === ruta.id);
      if (!d) return;
      panel.fijarAltura('recogido');
      mapa.fitBounds(d.limites, { padding: [32, 32] });
    });
  })
  .catch((e: Error) => {
    pintarErrorRutas(panel.seccionRutas, 'No se han podido cargar las rutas.');
    mostrarAviso(navigator.onLine ? e.message : 'Sin conexión: no se han podido cargar las rutas.');
  });

// Para las pruebas automáticas y para depurar desde la consola.
declare global {
  interface Window {
    potesTracker?: { mapa: typeof mapa; rutas: () => RutaDibujada[] };
  }
}
window.potesTracker = { mapa, rutas: () => dibujadas };
