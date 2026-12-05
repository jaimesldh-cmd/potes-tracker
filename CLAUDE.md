# Potes Tracker

App de rutas de senderismo para el viaje que hace cada año un grupo de amigos a Liébana y Picos de Europa. La base del viaje es el **Hotel del Oso, en Cosgaya** (43.11517, -4.72899). La interfaz es **en español**.

Este documento es la referencia del proyecto. Léelo entero antes de empezar y vuelve a él cuando haya dudas.

---

## 1. De dónde viene

Manuel (uno del grupo) hizo un primer prototipo con Claude: un único `mis-rutas.html` con Leaflet que carga GPX de Garmin y los guarda en el navegador. Funciona y ya tiene 21 rutas cargadas. Este proyecto **empieza de cero**, con una base más sólida, pero **respeta todo lo que él pidió**. Nada de la lista siguiente se puede quitar sin preguntar.

### Lo que pidió Manuel (se mantiene)

- App para **móvil (iPhone y Android) y navegador de PC**, instalable, sin tiendas de apps.
- **Formato GPX** como entrada principal (Garmin Connect → actividad → engranaje → «Exportar a GPX»). Se pueden subir varios a la vez y arrastrarlos a la ventana. Si un archivo ya está cargado, se detecta y no se duplica.
- **Mapa con todas las rutas**, cada una de un color, con un halo blanco para que se distinga sobre el satélite.
- **Lista con casillas** para mostrar u ocultar rutas, con botones «Todas» y «Ninguna» y un contador «N de M visibles».
- **Satélite como mapa por defecto.** Selector de capas con topográfico, curvas de nivel y calles. Si una capa no carga, sale un aviso discreto.
- **Bolita verde en el inicio y roja en el final** de cada ruta visible. La verde es algo mayor para que en las circulares se vean las dos. Al pasar el cursor muestran «Inicio» o «Final» y el nombre.
- **Ficha de la ruta** al tocarla: nombre, fecha, longitud, tiempo total, tiempo en movimiento y desnivel (+/−), con una **× para cerrarla y deseleccionar**.
- **Perfil de altitud** en la ficha (altitud frente a km) con cursor que indica km y altitud. Lo que quedó propuesto y hay que hacer: al recorrer el gráfico, **se mueve un punto sobre la ruta en el mapa**.
- Botón **«Ir al inicio»** con Google Maps, Waze, Apple Maps y la app predeterminada de Android (`geo:`).
- **«Solo esta»** (oculta las demás), **Renombrar** y **Eliminar**.
- **Eliminar marcadas (N)**, desactivado si no hay ninguna, con **doble confirmación**: la primera lista las rutas (hasta 8 con fecha) y la segunda avisa de que el borrado es permanente.
- **Exportar copia / Importar copia** en JSON.
- **Pin fijo «Hotel del Oso»** con el nombre siempre visible, aunque no haya rutas.
- **Nombre de la app: «Potes Tracker»** (cabecera y pestaña).
- Más adelante, **registro de usuarios** con correo, nombre de usuario y contraseña (ver fase 7).

---

## 2. Decisiones tomadas

### 2.1 Dos tipos de rutas, siempre bien diferenciados

| | **Rutas del grupo** | **Mis rutas** |
|---|---|---|
| Qué son | Las rutas de siempre del viaje | Las que cada uno añade para sí mismo |
| Quién las ve | Todo el que abre la app | Solo ese dispositivo |
| Dónde viven | Dentro del proyecto (`data/`) | En el navegador (IndexedDB) |
| Cómo se añaden | Se meten en el proyecto y se publica | Botón «Añadir GPX» |
| Renombrar / eliminar | No desde la app | Sí |
| Datos extra | Logística, notas, dificultad, época | Solo lo que sale del GPX + nombre |

**Tiene que quedar clarísimo en todo momento de qué tipo es cada ruta.** Requisitos:

- La lista tiene **dos secciones separadas** con su título: «Rutas del grupo» arriba y «Mis rutas» debajo. Cada sección tiene sus propios «Todas», «Ninguna» y contador.
- **Distinción visual en el mapa:** las del grupo con línea continua; las personales con línea discontinua. La leyenda del mapa lo explica.
- La **ficha** lleva una etiqueta visible: «Ruta del grupo» o «Mía · solo en este dispositivo».
- «Eliminar», «Renombrar» y «Eliminar marcadas» solo afectan a «Mis rutas». En las del grupo esos botones no aparecen.
- Si alguien sube un GPX que coincide con una ruta del grupo, se avisa («Esta ruta ya está en las rutas del grupo») y no se añade.
- «Exportar copia» e «Importar copia» solo incluyen «Mis rutas».
- Cuando «Mis rutas» está vacía, se muestra un texto que explica para qué sirve, junto al botón «Añadir GPX».
- En la ficha de una ruta personal hay un botón **«Proponer al grupo»**. Por ahora descarga el GPX limpio y explica que hay que pasárselo a quien mantiene el proyecto. Con cuentas (fase 7), será un envío real.

### 2.2 Sin cuentas por ahora, pero preparado para tenerlas

No hay registro en las primeras fases. El código accede a las rutas a través de una capa de almacenamiento (`RouteStore`) con dos implementaciones (`GroupRouteStore` de solo lectura y `LocalRouteStore` con IndexedDB), para poder añadir después una con servidor sin tocar la interfaz.

### 2.3 Los GPX se limpian siempre

Se usa el mismo módulo de procesado en el script de preparación de rutas del grupo y en el navegador para las personales (ver sección 5).

---

## 3. Stack y estructura

- **Vite + TypeScript**, sin framework de interfaz (o uno muy ligero si hace falta). Proyecto de varios archivos, no un único HTML.
- **Leaflet** para el mapa, por continuidad con el prototipo. Para que funcione offline, la librería va empaquetada en el proyecto, no desde una CDN.
- **PWA** con `vite-plugin-pwa` (Workbox): manifest, iconos y service worker.
- **Hosting:** GitHub Pages, con despliegue automático por GitHub Actions al hacer push a `main`. Añadir `<meta name="robots" content="noindex">`: es una app para el grupo, no para buscadores.
- Pide confirmación antes de añadir dependencias que no estén en esta lista.

Estructura orientativa:

```
data/
  gpx/grupo/            GPX originales de las rutas del grupo
  rutas-grupo.json      metadatos de cada ruta del grupo (lo editamos a mano)
  capas/                refugios, fuentes, etc. (generado por script)
scripts/
  procesar-rutas.ts     GPX + metadatos → public/data/rutas-grupo.procesadas.json
  descargar-capas.ts    Overpass (OSM) → data/capas/*.json
src/
  gpx/                  parser + limpieza + estadísticas (compartido)
  store/                RouteStore, GroupRouteStore, LocalRouteStore
  map/                  mapa, capas base, capas de montaña, dibujo de rutas
  ui/                   lista, ficha, perfil, diálogos, offline, GPS
```

---

## 4. Modelo de datos

### Rutas del grupo — `data/rutas-grupo.json` (editado a mano)

```jsonc
{
  "id": "fuente-de-cosgaya",
  "nombre": "Fuente Dé → Cosgaya",
  "gpx": ["activity_12665842590.gpx"],   // puede haber varias versiones de la misma ruta
  "color": "#d9480f",
  "tipo": "lineal",                       // circular | ida-y-vuelta | lineal
  "dificultad": "media",                  // fácil | media | difícil
  "epoca": "Todo el año salvo nieve",
  "logistica": {
    "aparcamiento": { "nombre": "Aparcamiento del teleférico de Fuente Dé", "lat": 0, "lon": 0 },
    "final":        { "nombre": "Hotel del Oso, Cosgaya", "lat": 43.11517, "lon": -4.72899 },
    "subida": "",                         // p. ej. "Teleférico de Fuente Dé", "Taxi 4x4"
    "vuelta": ""                          // p. ej. "Se acaba en el hotel", "Coche dejado abajo"
  },
  "notas": ""
}
```

Si faltan campos, la app los oculta. No inventes datos de logística o notas: si no están, se dejan vacíos y se marcan como pendientes en el README.

### Rutas personales (IndexedDB)

Mismo formato procesado, con `origen: "personal"`, el nombre (editable), la fecha de importación y la huella del archivo para detectar duplicados.

### Formato procesado (común)

Puntos simplificados `[lat, lon, ele, t]` divididos en tramos, más estadísticas: distancia, desnivel +/−, altitud mínima y máxima, tiempo total, tiempo en movimiento, fecha e inicio y final.

---

## 5. Procesado de GPX (módulo `src/gpx`)

Los GPX de Garmin traen errores que el prototipo no corregía. Pasos:

1. **Parsear** GPX 1.1 (trk/trkseg/trkpt con `ele`, `time` y extensiones de pulso y cadencia, que se ignoran por ahora).
2. **Nombre:** el que trae Garmin («Camaleño Senderismo») no sirve, porque todas las rutas se llaman igual. En las rutas del grupo manda `rutas-grupo.json`. En las personales, se propone «Ruta del 3 ago 2025» y se deja renombrar.
3. **Quitar puntos imposibles:** saltos a más de unos 8 m/s entre puntos.
4. **Partir en tramos** cuando hay un hueco de tiempo grande sin moverse o un salto de distancia sin puntos (teleférico, coche, reloj pausado). No se dibuja una línea recta en esos huecos.
5. **Tiempo en movimiento:** sumar solo intervalos con velocidad por encima de un umbral (unos 0,3–0,5 m/s, sobre ventana suavizada) y excluir los huecos largos.
6. **Desnivel:** suavizar la altitud (mediana móvil) y acumular con histéresis de unos 3–5 m para quitar el ruido del altímetro.
7. **Simplificar** con Douglas-Peucker (tolerancia de unos 3–5 m) conservando la altitud, para que pese poco y se dibuje rápido.

Valores de referencia con los GPX de `data/gpx/grupo/` (añadir tests que los comprueben con margen):

| Archivo | Distancia | Desnivel (+/−) | Tiempo total | En movimiento | Pausas largas |
|---|---|---|---|---|---|
| `activity_12665842590.gpx` (9 nov 2023) | ~16,8 km | ~+620 / −1.020 m | 6 h 43 min | ~4 h 20 min | 4 pausas (31, 65, 13 y 9 min) |
| `activity_17450396465.gpx` (3 nov 2024) | ~2,9 km | ~0 / −220 m | 44 min | ~41 min | ninguna |

Sin limpiar, el desnivel del primero sale ~125 m más alto en cada sentido.

Hay rutas en las que solo se baja (en la captura del prototipo de Manuel hay una de +3 / −1.637 m que empieza a 2.338 m). Probablemente subieron en teleférico o en 4x4. No es un error: lo explica el campo `logistica.subida`.

---

## 6. Funcionalidades nuevas

### 6.1 Logística

- La ficha de las rutas del grupo tiene un bloque **«Cómo se hace»**: aparcamiento, cómo se sube, dónde se acaba y cómo se vuelve.
- El botón «Ir al inicio» (de Manuel) lleva al **aparcamiento** si está definido y, si no, al primer punto del GPX. Se añade también **«Ir al final»**, útil para dejar un coche abajo.
- En las lineales, se muestra la distancia en línea recta entre inicio y final.

### 6.2 Capas de montaña

Cada capa se activa y desactiva desde el selector, con su propio icono (sin imágenes remotas: SVG o divIcon):

- **Refugios y cabañas:** `tourism=alpine_hut`, `tourism=wilderness_hut`, `amenity=shelter`. En el popup: nombre, altitud, si está guardado, teléfono o web si los hay.
- **Fuentes y agua:** `amenity=drinking_water`, `natural=spring`, `amenity=fountain` con agua. Indicar si es potable (`drinking_water=yes/no`) cuando el dato exista y avisar de que no está garantizado.
- **Aparcamientos:** `amenity=parking`.
- **Miradores:** `tourism=viewpoint`.
- **Teleféricos y remontes:** `aerialway=*`.
- **Cumbres con nombre:** `natural=peak` con nombre y altitud.

Los datos se descargan de OpenStreetMap con la API de Overpass, con un script, para la caja de Picos y Liébana (aprox. lat 43.05–43.35, lon −5.15 a −4.55). Se guardan en `data/capas/` y van **dentro de la app** para que funcionen sin cobertura. El script se puede volver a ejecutar para actualizarlas. Atribución obligatoria: «© colaboradores de OpenStreetMap».

En la ficha de cada ruta: **«En esta ruta»**, una lista de fuentes y refugios a menos de unos 150 m del trazado, con el km en el que aparecen. También se marcan en el perfil de altitud.

### 6.3 Mapas base

- **Satélite por defecto** (como pidió Manuel). Ofrecer **PNOA del IGN** (ortofoto de España, mejor que la de Esri en la zona) y mantener **Esri World Imagery** como alternativa.
- **Topográfico IGN (MTN)**, el mapa de montaña de referencia en España, con curvas de nivel.
- **OpenTopoMap** (curvas de nivel) y **OpenStreetMap** (calles).
- Los servicios WMTS del IGN se publican con licencia CC BY 4.0 con atribución. **Verifica en la documentación oficial** las URL y las condiciones de uso de cada proveedor antes de dejarlos fijos.

### 6.4 Modo offline

En gran parte de Picos no hay cobertura. Objetivo: que la app sea útil en plena ruta sin datos.

- La app, las rutas del grupo y las capas de montaña se guardan en caché al instalarla.
- Las teselas que se ven con conexión se guardan en caché (cache-first).
- Botón **«Descargar mapa de Picos»**: descarga una capa (preferiblemente topográfico IGN) para la caja de la zona entre zoom 10 y 15. Antes de empezar muestra cuántas teselas y MB son, con barra de progreso, descarga con pocas peticiones a la vez, se puede cancelar y permite borrar lo descargado. Respeta las condiciones del proveedor: no hacer descargas masivas de los servidores de OpenStreetMap ni de OpenTopoMap.
- Pedir almacenamiento persistente (`navigator.storage.persist()`) y mostrar cuánto ocupa.
- Indicador visible de «Sin conexión · usando mapa guardado».
- Tener en cuenta los límites de iOS: el almacenamiento solo es estable si la app está instalada en la pantalla de inicio. Explicarlo en la pantalla de ayuda.
- Alternativa para estudiar más adelante: un archivo PMTiles de la zona alojado con la app.

### 6.5 «Dónde estoy»

- Botón que activa el GPS (`watchPosition`): punto azul con círculo de precisión. El GPS funciona sin datos.
- Con una ruta seleccionada, se calcula el punto más cercano del trazado y se muestra: **km hechos y km que quedan, desnivel que queda (+/−), tiempo estimado restante y próxima fuente o refugio por delante**.
- Aviso si te alejas más de unos 100 m del trazado.
- El tiempo restante se estima con el ritmo real del grupo (calculado de sus GPX, en llano y en subida o bajada), no con una fórmula genérica.

---

## 7. Diseño

- **Pensada primero para el móvil**: mapa a pantalla completa y un panel inferior deslizable para la lista y la ficha. En PC, panel lateral a la izquierda como en el prototipo.
- Respetar las convenciones de Manuel: colores por ruta, halo blanco, bolitas verde y roja, ficha con ×.
- Botones de 44 px como mínimo, que se usan con guantes y al sol: buen contraste.
- Todo en español, con números y fechas en formato español (10,8 km; 3 ago 2025).

---

## 8. Fases

Cada fase termina con la app funcionando, probada en el navegador y desplegada.

1. **Base del proyecto:** Vite + TS, Leaflet, capas base, Hotel del Oso, despliegue en GitHub Pages.
2. **Módulo GPX y rutas del grupo:** parser, limpieza, tests con los valores de la sección 5, script de preparación y las dos rutas de ejemplo dibujadas.
3. **Todo lo del prototipo de Manuel** (sección 1) sobre las rutas del grupo, con la ficha, el perfil y el punto que se mueve en el mapa.
4. **«Mis rutas»:** importación, IndexedDB, renombrar, eliminar, eliminar marcadas, exportar/importar copia y la separación clara de la sección 2.1.
5. **Logística y capas de montaña** (6.1, 6.2, 6.3).
6. **Offline y «Dónde estoy»** (6.4, 6.5) y app instalable.
7. **Cuentas (más adelante, se decidirá entonces):** lo que pidió Manuel era correo, nombre de usuario y contraseña. La propuesta era Supabase en región UE, con reglas por fila. Daría sincronización entre dispositivos, «Proponer al grupo» real, marcar rutas hechas, comentarios y fotos. Antes de empezar: revisar el plan gratuito (los proyectos se pausan tras una semana sin uso), el envío de correos y el RGPD.

---

## 9. Cómo trabajar en este proyecto

- **Prueba cada cambio en un navegador real** (servidor de Vite y comprobación visual o con Playwright), en ancho de móvil y de PC. El prototipo anterior se entregó varias veces sin probar.
- Commits pequeños y con mensajes claros en español.
- No elimines funciones de la sección 1 sin preguntar.
- No inventes datos de las rutas (nombres, aparcamientos, notas). Lo que falte se apunta en «Pendiente» en el README.
- Mantén un README con: cómo añadir una ruta del grupo (copiar el GPX, añadir la entrada en `rutas-grupo.json`, ejecutar el script y publicar), cómo actualizar las capas y cómo desplegar.

---

## 10. Pendiente de datos

- Lista de las rutas del grupo con su nombre real. Manuel tiene 21 GPX cargados en su prototipo: pedírselos.
- Para cada ruta: aparcamiento, cómo se sube, final, cómo se vuelve, dificultad, época y notas.
- Confirmar los nombres provisionales de las dos rutas de ejemplo:
  - `activity_12665842590.gpx`: sale a ~1.070 m cerca de Fuente Dé y acaba a ~665 m junto al Hotel del Oso (Cosgaya). Provisional: «Fuente Dé → Cosgaya».
  - `activity_17450396465.gpx`: sale a ~513 m unos 2,5 km al oeste de Potes y acaba en Potes (~290 m). Provisional: «… → Potes» (¿desde Santo Toribio?).
