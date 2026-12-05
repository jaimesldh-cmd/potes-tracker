// Primero los estilos de Leaflet, para que los nuestros los puedan ajustar.
import 'leaflet/dist/leaflet.css';
import './estilos.css';
import L from 'leaflet';
import { cargarCapas } from './capas/cargar';
import { HOTEL } from './config';
import { Estado } from './estado';
import { CapasMontana } from './map/capas-montana';
import { crearMapa } from './map/mapa';
import { CapaRutas, encuadrar } from './map/rutas';
import { RutasDelProyecto } from './store/route-store';
import { mostrarAviso } from './ui/avisos';
import { Ficha } from './ui/ficha';
import { ListaRutas, pintarErrorRutas } from './ui/lista-rutas';
import { construirVerEnMapa } from './ui/ver-en-mapa';
import { construirSinConexion } from './ui/sin-conexion';
import { registerSW } from 'virtual:pwa-register';
import { crearPanel } from './ui/panel';
import { CapaPosicion } from './map/posicion';
import { Gps } from './seguimiento/gps';
import { RutaIniciada } from './seguimiento/ruta-iniciada';
import { RITMO_POR_DEFECTO, calcularRitmo, type Ritmo } from './seguimiento/ritmo';

const { mapa, control, capas: capasBase } = crearMapa(document.getElementById('mapa')!);
const capasMontana = new CapasMontana(mapa, control);
const panel = crearPanel(document.getElementById('panel')!, () => mapa.invalidateSize());
const estado = new Estado();
const capaRutas = new CapaRutas(mapa, estado);
const lista = new ListaRutas(panel.seccionRutas, estado);
const gps = new Gps();
const posicion = new CapaPosicion(mapa, gps);
let ritmo: Ritmo = RITMO_POR_DEFECTO;
const rutaIniciada = new RutaIniciada({
  estado,
  gps,
  posicion,
  ritmo: () => ritmo,
  sitio: (capa, id) => capasMontana.sitio(capa, id),
  mapa,
  capaRutas,
  tapaMapa: () => panel.tapaMapa(),
  alIniciar: () => {
    // En el móvil, el panel se recoge para ver el mapa.
    if (panel.tapaMapa() > 0) panel.fijarAltura('recogido');
  },
});
construirVerEnMapa(panel.seccionVer, capasMontana);
construirSinConexion(panel.seccionSinConexion, mapa, capasBase);

// Service worker: la app se guarda para usarla sin conexión y se actualiza sola.
if ('serviceWorker' in navigator) registerSW({ immediate: true });
const ficha = new Ficha(panel.ficha, {
  estado,
  alMoverCursor: (pos) => capaRutas.moverCursor(pos),
  sitio: (capa, id) => capasMontana.sitio(capa, id),
  abrirSitio: (capa, id) => capasMontana.abrir(capa, id),
  rutaIniciada: () => rutaIniciada.id,
  iniciarRuta: (id) => rutaIniciada.iniciar(id),
  terminarRuta: () => rutaIniciada.terminar(),
});
rutaIniciada.alCambiar(() => ficha.refrescarIniciar());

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
  if (nueva && rutaIniciada.id !== ruta.id) {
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
    ritmo = calcularRitmo(rutas);
    lista.construir();
    encuadrar(mapa, capaRutas.limitesVisibles(), { extra: L.latLng(HOTEL.lat, HOTEL.lon) });
    rutaIniciada.retomar();
  })
  .catch((e: Error) => {
    pintarErrorRutas(panel.seccionRutas, 'No se han podido cargar las rutas.');
    mostrarAviso(navigator.onLine ? e.message : 'Sin conexión: no se han podido cargar las rutas.');
  });

cargarCapas()
  .then((datos) => {
    capasMontana.cargar(datos);
    ficha.refrescarSitios();
  })
  .catch(() => mostrarAviso('No se han podido cargar los pueblos, refugios y fuentes.'));

// Para las pruebas automáticas y para depurar desde la consola.
declare global {
  interface Window {
    potesTracker?: {
      mapa: L.Map;
      estado: Estado;
      capaRutas: CapaRutas;
      capasMontana: CapasMontana;
      rutaIniciada: RutaIniciada;
      gps: Gps;
    };
  }
}
window.potesTracker = { mapa, estado, capaRutas, capasMontana, rutaIniciada, gps };
