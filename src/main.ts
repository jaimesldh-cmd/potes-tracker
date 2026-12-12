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
import { construirTipoMapa } from './ui/tipo-mapa';
import { Carrusel } from './ui/carrusel';
import { PerfilEnMapa } from './ui/perfil-mapa';
import { Cuenta } from './grupo/cuenta';
import { SitiosAMano } from './grupo/sitios-a-mano';
import { SitiosUi } from './ui/sitios-ui';
import { sitiosEnRuta } from './capas/cercanos';
import type { SitioEnRuta } from './capas/tipos';
import type { Ruta } from './store/tipos';
import { cambiarNombre, descargarNombres, nombresGuardados, type Nombres } from './grupo/nombres-rutas';
import { descargarQuitadas, quitadasGuardadas, quitarRuta, recuperarRuta } from './grupo/rutas-quitadas';
import { Fotos } from './fotos/fotos';
import { FotosRuta } from './ui/fotos-ui';
import { construirCuenta } from './ui/cuenta-ui';
import { construirSinConexion } from './ui/sin-conexion';
import { registerSW } from 'virtual:pwa-register';
import { crearPanel } from './ui/panel';
import { CapaPosicion } from './map/posicion';
import { Gps } from './seguimiento/gps';
import { RutaIniciada } from './seguimiento/ruta-iniciada';
import { RITMO_POR_DEFECTO, calcularRitmo, type Ritmo } from './seguimiento/ritmo';

const mapas = crearMapa(document.getElementById('mapa')!);
const { mapa, capas: capasBase } = mapas;
const capasMontana = new CapasMontana(mapa);
const panel = crearPanel(document.getElementById('panel')!, () => mapa.invalidateSize());
const estado = new Estado();
const capaRutas = new CapaRutas(mapa, estado);
const lista = new ListaRutas(panel.seccionRutas, estado, {
  // Solo el administrador puede arrastrar una ruta para quitarla (pedido el 12 dic 2026).
  puedeQuitar: () => cuenta.admin,
  quitar: async (ruta) => estado.fijarQuitadas(await quitarRuta(ruta.id)),
  renombrar: async (ruta, nombre) => aplicarNombres(await cambiarNombre(ruta.id, nombre)),
});
/** Nombres cambiados por el administrador (CLAUDE.md 6.9); sin cambio, el de data/rutas.json. */
const nombreOriginal = new Map<string, string>();
function aplicarNombres(n: Nombres): void {
  let cambia = false;
  for (const r of estado.todas) {
    if (!nombreOriginal.has(r.id)) nombreOriginal.set(r.id, r.nombre);
    const nombre = n[r.id] ?? nombreOriginal.get(r.id)!;
    if (nombre !== r.nombre) cambia = true;
    r.nombre = nombre;
  }
  // Rehacer la lista a mitad de un arrastre lo estropea: solo si ha cambiado algo.
  if (!cambia) return;
  lista.construir();
  carrusel.rehacer();
  ficha.refrescarNombre();
}
// Móvil: tarjetas de las rutas sobre el mapa. La que se ve en el centro se destaca.
const carrusel = new Carrusel(
  estado,
  (id) => {
    if (panel.esPc()) return;
    capaRutas.resaltar(id);
    const limites = capaRutas.limites(id);
    if (limites) encuadrar(mapa, [limites], { abajo: carrusel.alto() });
  },
  () => document.documentElement.style.setProperty('--alto-carrusel', `${carrusel.alto()}px`),
  () => {
    if (panel.esPc()) return;
    capaRutas.resaltar(null);
    encuadrar(mapa, capaRutas.limitesVisibles(), { extra: L.latLng(HOTEL.lat, HOTEL.lon), abajo: carrusel.alto() });
  },
);
panel.alCerrar(() => estado.seleccionar(null));
// Móvil: tocar una ruta en el mapa saca su tarjeta abajo (tocar la tarjeta abre la ficha).
// En PC, la ficha sale al lado del mapa, así que se abre directamente.
capaRutas.alTocar = (id) => (panel.esPc() ? estado.seleccionar(id) : carrusel.ensenar(id));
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
  tapaMapa: () => carrusel.alto(),
  // En el móvil, se cierra la ficha para ver el mapa.
  alIniciar: () => panel.cerrar(),
  abrirFicha: () => panel.mostrarFicha(true),
  // «＋ Añadir» en plena ruta: donde estás (si hay GPS) o tocando el mapa.
  anadirSitio: () => {
    const p = gps.ultima;
    sitiosUi.anadir(p ? L.latLng(p.lat, p.lon) : undefined);
  },
  alternarPerfil: () => {
    const ruta = rutaIniciada.rutaActual;
    if (!ruta) return;
    if (perfilMapa.estaAbierta()) {
      history.back();
      return;
    }
    panel.cederHistoria({ potesPerfilMapa: true });
    perfilMapa.abrir(ruta, ficha.marcas(ruta), false);
    const p = rutaIniciada.ultimo;
    perfilMapa.fijarPosicion(p && !p.lejos ? p.enRuta.km : null);
  },
});
construirTipoMapa(panel.seccionMapa, mapas);
construirVerEnMapa(panel.seccionVer, capasMontana, () => sitiosUi.anadir());
construirSinConexion(panel.seccionSinConexion, mapa, capasBase);

// Service worker: la app se guarda para usarla sin conexión y se actualiza sola.
// Con la app instalada, el móvil no la vuelve a cargar al volver a ella (sigue en segundo
// plano): se busca versión nueva cada vez que vuelves a la app y cada media hora. Si la
// hay, la app se recarga sola y sigue donde estaba (la ruta iniciada se retoma).
if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registro) {
      if (!registro) return;
      const buscar = () => {
        if (navigator.onLine) registro.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && buscar());
      setInterval(buscar, 30 * 60 * 1000);
    },
  });
}
// Móvil: el perfil de altitud sobre el mapa; al cerrarlo se vuelve a la ficha.
const perfilMapa = new PerfilEnMapa(mapa, capaRutas, () => {
  // Con la ruta iniciada se queda en el mapa; si no, se vuelve a la ficha.
  if (!rutaIniciada.id && estado.seleccionada) panel.mostrarFicha(true);
});
// Cuenta del grupo y fotos privadas (CLAUDE.md 6.7).
const cuenta = new Cuenta();
const fotos = new Fotos();
const ficha = new Ficha(panel.ficha, {
  estado,
  alMoverCursor: (pos) => capaRutas.moverCursor(pos),
  sitio: (capa, id) => capasMontana.sitio(capa, id),
  abrirSitio: (capa, id) => {
    // En el móvil la ficha tapa el mapa: se vuelve al mapa para ver el sitio.
    panel.cerrar();
    capasMontana.abrir(capa, id);
  },
  rutaIniciada: () => rutaIniciada.id,
  iniciarRuta: (id) => rutaIniciada.iniciar(id),
  terminarRuta: () => rutaIniciada.terminar(),
  marcasExtra: (ruta) => fotosRuta.marcas(ruta),
  verPerfilEnMapa: (ruta, marcas) => {
    panel.cederHistoria({ potesPerfilMapa: true });
    perfilMapa.abrir(ruta, marcas);
  },
});
const fotosRuta = new FotosRuta(panel.ficha.querySelector('[data-bloque="fotos"]')!, {
  cuenta,
  fotos,
  abrirCuenta: () => panel.abrirApartado('cuenta'),
  verEnMapa: (lat, lon) => {
    panel.cerrar();
    mapa.setView([lat, lon], Math.max(mapa.getZoom(), 16));
    capaRutas.moverCursor([lat, lon]);
  },
  alCambiar: () => ficha.refrescarSitios(),
});
// Cambiar el mapa a mano: añadir, quitar o renombrar pueblos, refugios, fuentes… (CLAUDE.md 6.9).
const sitiosAMano = new SitiosAMano();
const sitiosUi = new SitiosUi({
  mapa,
  cuenta,
  sitios: sitiosAMano,
  pedirCuenta: () => panel.abrirApartado('cuenta'),
  dejarVerMapa: () => panel.cerrar(),
  encenderCapa: (capa) => capasMontana.fijar(capa, true),
});
capasMontana.accionesPopup = (capa, sitio) => sitiosUi.acciones(capa, sitio);
/** Las fuentes y refugios junto a cada ruta, con los cambios a mano. */
const enRutaOriginal = new WeakMap<Ruta, SitioEnRuta[]>();
const aplicarSitios = () => {
  capasMontana.fijarCambios(sitiosAMano.cambios());
  const quitados = capasMontana.quitados();
  const anadidos = capasMontana.anadidos();
  const firma = (r: Ruta) => (r.enRuta ?? []).map((s) => s.id).join(',');
  const antes = estado.todas.map(firma).join('|');
  for (const ruta of estado.todas) {
    if (!enRutaOriginal.has(ruta)) enRutaOriginal.set(ruta, ruta.enRuta ?? []);
    ruta.enRuta = [
      ...enRutaOriginal.get(ruta)!.filter((s) => !quitados.has(s.id)),
      ...sitiosEnRuta(ruta.tramos, anadidos, 150),
    ].sort((a, b) => a.km - b.km);
  }
  // Solo se repinta si han cambiado las fuentes o refugios de alguna ruta.
  if (estado.todas.length && estado.todas.map(firma).join('|') !== antes) {
    lista.construir();
    carrusel.rehacer();
    ficha.refrescarSitios();
  }
};
sitiosAMano.alCambiar(aplicarSitios);
cuenta.alCambiar(() => cuenta.estado === 'dentro' && void sitiosAMano.sincronizar());

construirCuenta(panel.seccionCuenta, cuenta, () => void fotosRuta.cargar(), {
  quitadas: () => estado.todas.filter((r) => estado.quitadas.has(r.id)),
  recuperar: async (id) => estado.fijarQuitadas(await recuperarRuta(id)),
  cambiosMapa: () => sitiosAMano.cambios(),
  deshacerCambio: (id) => sitiosAMano.deshacer(id),
});
void cuenta.iniciar();
void sitiosAMano.sincronizar();
// Si el administrador cambia el código, al volver a la app se pide el nuevo.
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void cuenta.recomprobar());
rutaIniciada.alCambiar(() => {
  ficha.refrescarIniciar();
  if (!rutaIniciada.id) {
    ficha.fijarPosicion(null, null);
    if (perfilMapa.estaAbierta()) perfilMapa.cerrar();
  }
});
// Con la ruta iniciada, el perfil marca dónde estás.
rutaIniciada.alProgreso((p, ruta) => {
  const km = p.lejos ? null : p.enRuta.km;
  ficha.fijarPosicion(ruta.id, km);
  if (perfilMapa.id === ruta.id) perfilMapa.fijarPosicion(km);
});
perfilMapa.alCambiar(() => rutaIniciada.marcarPerfil(perfilMapa.estaAbierta()));

// Ficha abierta o lista, según haya ruta seleccionada.
estado.alCambiar(() => {
  const ruta = estado.rutaSeleccionada;
  // Otra ruta (o ninguna): el perfil sobre el mapa ya no vale.
  if (perfilMapa.estaAbierta() && ruta?.id !== perfilMapa.id) perfilMapa.cerrar();
  if (!ruta) {
    if (!panel.ficha.hidden) {
      panel.mostrarFicha(false);
      ficha.olvidar();
    }
    return;
  }
  const nueva = ficha.mostrar(ruta);
  fotosRuta.mostrar(ruta);
  panel.mostrarFicha(true);
  if (nueva && rutaIniciada.id !== ruta.id) {
    const limites = capaRutas.limites(ruta.id);
    if (limites) encuadrar(mapa, [limites], { abajo: carrusel.alto() });
    ficha.enfocar();
  }
});

new RutasDelProyecto()
  .listar()
  .then((rutas) => {
    estado.cargar(rutas, quitadasGuardadas());
    aplicarNombres(nombresGuardados());
    void descargarNombres().then((n) => n && aplicarNombres(n));
    // La lista de rutas quitadas, al día (sin cobertura vale la guardada).
    void descargarQuitadas().then((q) => q && estado.fijarQuitadas(q));
    ritmo = calcularRitmo(rutas);
    lista.construir();
    aplicarSitios();
    encuadrar(mapa, capaRutas.limitesVisibles(), { extra: L.latLng(HOTEL.lat, HOTEL.lon), abajo: carrusel.alto() });
    rutaIniciada.retomar();
  })
  .catch((e: Error) => {
    pintarErrorRutas(panel.seccionRutas, 'No se han podido cargar las rutas.');
    mostrarAviso(navigator.onLine ? e.message : 'Sin conexión: no se han podido cargar las rutas.');
  });

cargarCapas()
  .then((datos) => {
    capasMontana.cargar(datos);
    aplicarSitios();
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
