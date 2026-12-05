// Primero los estilos de Leaflet, para que los nuestros los puedan ajustar.
import 'leaflet/dist/leaflet.css';
import './estilos.css';
import L from 'leaflet';
import { HOTEL } from './config';
import { Estado } from './estado';
import { crearMapa } from './map/mapa';
import { CapaRutas, encuadrar } from './map/rutas';
import { RutasDelProyecto } from './store/route-store';
import { mostrarAviso } from './ui/avisos';
import { Ficha } from './ui/ficha';
import { ListaRutas, pintarErrorRutas } from './ui/lista-rutas';
import { crearPanel } from './ui/panel';

const { mapa } = crearMapa(document.getElementById('mapa')!);
const panel = crearPanel(document.getElementById('panel')!, () => mapa.invalidateSize());
const estado = new Estado();
const capaRutas = new CapaRutas(mapa, estado);
const lista = new ListaRutas(panel.seccionRutas, estado);
const ficha = new Ficha(panel.ficha, estado, (pos) => capaRutas.moverCursor(pos));

// Ficha abierta o lista, según haya ruta seleccionada.
estado.alCambiar(() => {
  const ruta = estado.rutaSeleccionada;
  if (!ruta) {
    if (!panel.ficha.hidden) {
      panel.mostrarFicha(false);
      ficha.olvidar();
    }
    return;
  }
  const nueva = ficha.mostrar(ruta);
  panel.mostrarFicha(true);
  if (nueva) {
    if (panel.altura() === 'recogido') panel.fijarAltura('medio');
    const limites = capaRutas.limites(ruta.id);
    if (limites) encuadrar(mapa, [limites], { abajo: panel.tapaMapa() });
    ficha.enfocar();
  }
});

new RutasDelProyecto()
  .listar()
  .then((rutas) => {
    estado.cargar(rutas);
    lista.construir();
    encuadrar(mapa, capaRutas.limitesVisibles(), { extra: L.latLng(HOTEL.lat, HOTEL.lon) });
  })
  .catch((e: Error) => {
    pintarErrorRutas(panel.seccionRutas, 'No se han podido cargar las rutas.');
    mostrarAviso(navigator.onLine ? e.message : 'Sin conexión: no se han podido cargar las rutas.');
  });

// Para las pruebas automáticas y para depurar desde la consola.
declare global {
  interface Window {
    potesTracker?: { mapa: L.Map; estado: Estado; capaRutas: CapaRutas };
  }
}
window.potesTracker = { mapa, estado, capaRutas };
