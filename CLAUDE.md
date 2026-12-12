# Potes Tracker

App de rutas de senderismo para el viaje que hace cada año un grupo de amigos a Liébana y Picos de Europa. La base del viaje es el **Hotel del Oso, en Cosgaya** (43.11517, -4.72899). La interfaz es **en español**.

Este documento es la referencia del proyecto. Léelo entero antes de empezar y vuelve a él cuando haya dudas.

- **Repositorio:** https://github.com/jaimesldh-cmd/potes-tracker (público)
- **App publicada:** https://jaimesldh-cmd.github.io/potes-tracker/

> **Obligatorio, no olvidar nunca:** quedan pendientes, por petición expresa del usuario, las **características de cada ruta (6.6)** y las **fotos situadas en la ruta (6.7)**. Al acabar cada fase, recordárselo al usuario y preguntarle si ya tiene los datos (las características las decide con el resto del grupo).

---

## 1. De dónde viene

Manuel (uno del grupo) hizo un primer prototipo con Claude: un único `mis-rutas.html` con Leaflet que carga GPX de Garmin y los guarda en el navegador. Funciona y ya tiene 21 rutas cargadas. Este proyecto **empieza de cero**, con una base más sólida, pero **respeta lo que él pidió** salvo lo que se ha decidido quitar (ver 1.2). Nada de la lista 1.1 se puede quitar sin preguntar.

### 1.1 Lo que pidió Manuel (se mantiene)

- App para **móvil (iPhone y Android) y navegador de PC**, instalable, sin tiendas de apps.
- **Formato GPX** como formato de las rutas (Garmin Connect → actividad → engranaje → «Exportar a GPX»). Los GPX se añaden al proyecto, no desde la app (ver 2.1).
- **Mapa con todas las rutas**, cada una de un color, con un halo blanco para que se distinga sobre el satélite.
- **Lista con casillas** para mostrar u ocultar rutas, con botones «Todas» y «Ninguna» y un contador «N de M visibles».
- **Satélite como mapa por defecto.** Selector de capas con topográfico, curvas de nivel y calles. Si una capa no carga, sale un aviso discreto.
- **Bolita verde en el inicio y roja en el final** de cada ruta visible. La verde es algo mayor para que en las circulares se vean las dos. Al pasar el cursor muestran «Inicio» o «Final» y el nombre.
- **Ficha de la ruta** al tocarla: nombre, fecha, longitud, tiempo total, tiempo en movimiento y desnivel (+/−), con una **× para cerrarla y deseleccionar**.
- **Perfil de altitud** en la ficha (altitud frente a km) con cursor que indica km y altitud. Lo que quedó propuesto y hay que hacer: al recorrer el gráfico, **se mueve un punto sobre la ruta en el mapa**.
- Botón **«Ir al inicio»** con Google Maps, Waze, Apple Maps y la app predeterminada de Android (`geo:`).
- ~~**«Solo esta»** (oculta las demás).~~ Quitado el 6 dic 2026 a petición del usuario (ver sección 7).
- **Pin fijo «Hotel del Oso»** con el nombre siempre visible, aunque no haya rutas.
- **Nombre de la app: «Potes Tracker»** (cabecera y pestaña).
- Más adelante, **registro de usuarios** con correo, nombre de usuario y contraseña (ver fase 6).

### 1.2 Lo que se ha quitado (decisión del 5 dic 2026)

Todas las rutas las carga quien mantiene el proyecto, con Claude Code. Por eso se quitan de la app las funciones para gestionar rutas desde el navegador que tenía el prototipo:

- Subir GPX desde la app (varios a la vez, arrastrar a la ventana, detección de duplicados).
- Renombrar y Eliminar rutas. *(12 dic 2026: el usuario quiere volver a poder cambiar los nombres y quitar rutas desde la app, ver 6.9.)*
- «Eliminar marcadas (N)» con doble confirmación.
- Exportar e importar copia en JSON.
- «Mis rutas» (rutas personales guardadas solo en el dispositivo) y «Proponer al grupo».

---

## 2. Decisiones tomadas

### 2.1 Una sola lista de rutas, cargada en el proyecto

- Hay **un único tipo de ruta**. La lista del panel se llama **«Rutas»**.
- Las rutas viven dentro del proyecto (`data/`) y las ve todo el que abre la app.
- **Cómo se añade una ruta:** se copia el GPX en `data/gpx/`, se añade su entrada en `data/rutas.json`, se ejecuta el script de preparación y se publica. Normalmente lo hace Claude Code a petición del usuario. Ver la sección 9.
- En la app no hay botones para añadir, renombrar ni eliminar rutas.
- Cada ruta puede llevar datos extra: logística, notas, dificultad y época.

### 2.2 Sin cuentas por ahora, pero preparado para tenerlas

No hay registro en las primeras fases. El código lee las rutas a través de una capa de almacenamiento (`RouteStore`), con una implementación de solo lectura sobre los datos del proyecto, para poder añadir después una con servidor sin tocar la interfaz.

### 2.3 Los GPX se limpian siempre

El script de preparación usa el módulo de procesado (ver sección 5) antes de publicar las rutas.

---

## 3. Stack y estructura

- **Vite + TypeScript**, sin framework de interfaz (o uno muy ligero si hace falta). Proyecto de varios archivos, no un único HTML.
- **Leaflet** para el mapa, por continuidad con el prototipo. Para que funcione offline, la librería va empaquetada en el proyecto, no desde una CDN.
- **PWA** con `vite-plugin-pwa` (Workbox): manifest, iconos y service worker.
- **Hosting:** GitHub Pages, con despliegue automático por GitHub Actions al hacer push a `main`. Añadir `<meta name="robots" content="noindex">`: es una app para el grupo, no para buscadores.
- **Herramientas de desarrollo** aprobadas: Vitest (tests), Playwright (pruebas en navegador), tsx (scripts), @types/node, y para la PWA `vite-plugin-pwa` con sus módulos de Workbox (`workbox-window`, `-precaching`, `-routing`, `-strategies`, `-expiration`, `-cacheable-response`, `-core`).
- **Dependencia de la app** aprobada el 6 dic 2026: `@supabase/supabase-js` (cuentas y fotos privadas del grupo).
- Pide confirmación antes de añadir dependencias que no estén en esta lista.

Estructura orientativa:

```
data/
  gpx/                  GPX originales de las rutas
  rutas.json            metadatos de cada ruta (lo editamos a mano)
  capas/                refugios, fuentes, etc. (generado por script)
scripts/
  procesar-rutas.ts     GPX + metadatos → public/data/rutas.procesadas.json
  descargar-capas.ts    Overpass (OSM) → data/capas/*.json
src/
  gpx/                  parser + limpieza + estadísticas
  store/                RouteStore (solo lectura sobre los datos del proyecto)
  map/                  mapa, capas base, capas de montaña, dibujo de rutas
  ui/                   lista, ficha, perfil, diálogos, offline, GPS
```

---

## 4. Modelo de datos

### Rutas — `data/rutas.json` (editado a mano)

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

### Formato procesado

Puntos simplificados `[lat, lon, ele, t]` divididos en tramos, más estadísticas: distancia, desnivel +/−, altitud mínima y máxima, tiempo total, tiempo en movimiento, fecha e inicio y final.

---

## 5. Procesado de GPX (módulo `src/gpx`)

Los GPX de Garmin traen errores que el prototipo no corregía. Pasos:

1. **Parsear** GPX 1.1 (trk/trkseg/trkpt con `ele`, `time` y extensiones de pulso y cadencia, que se ignoran por ahora).
2. **Nombre:** el que trae Garmin («Camaleño Senderismo») no sirve, porque todas las rutas se llaman igual. Manda el de `rutas.json`.
3. **Quitar puntos imposibles:** saltos a más de unos 8 m/s entre puntos.
4. **Partir en tramos** cuando hay un hueco de tiempo grande sin moverse o un salto de distancia sin puntos (teleférico, coche, reloj pausado). No se dibuja una línea recta en esos huecos.
5. **Tiempo en movimiento:** sumar solo intervalos con velocidad por encima de un umbral (unos 0,3–0,5 m/s, sobre ventana suavizada) y excluir los huecos largos.
6. **Desnivel:** suavizar la altitud (mediana móvil) y acumular con histéresis de unos 3–5 m para quitar el ruido del altímetro.
7. **Simplificar** con Douglas-Peucker (tolerancia de unos 3–5 m) conservando la altitud, para que pese poco y se dibuje rápido.

Valores de referencia con los GPX de `data/gpx/` (añadir tests que los comprueben con margen):

| Archivo | Distancia | Desnivel (+/−) | Tiempo total | En movimiento | Pausas largas |
|---|---|---|---|---|---|
| `activity_12665842590.gpx` (9 nov 2023) | ~16,8 km | ~+620 / −1.020 m | 6 h 43 min | ~4 h 20 min | 4 pausas (31, 65, 13 y 9 min) |
| `activity_17450396465.gpx` (3 nov 2024) | ~2,9 km | ~0 / −220 m | 44 min | ~41 min | ninguna |

Sin limpiar, el desnivel del primero sale ~125 m más alto en cada sentido.

Hay rutas en las que solo se baja (en la captura del prototipo de Manuel hay una de +3 / −1.637 m que empieza a 2.338 m). Probablemente subieron en teleférico o en 4x4. No es un error: lo explica el campo `logistica.subida`.

---

## 6. Funcionalidades nuevas

### 6.1 Logística

- La ficha de las rutas tiene un bloque **«Cómo se hace»**: aparcamiento, cómo se sube, dónde se acaba y cómo se vuelve.
- El botón «Ir al inicio» (de Manuel) lleva al **aparcamiento** si está definido y, si no, al primer punto del GPX. Se añade también **«Ir al final»**, útil para dejar un coche abajo.
- En las lineales, se muestra la distancia en línea recta entre inicio y final.

### 6.2 Capas de montaña

Cada capa se activa y desactiva desde un apartado del menú, **«Qué ver en el mapa»**, con un interruptor por capa (pedido el 5 dic 2026). La elección se recuerda. El selector de capas de Leaflet sobre el mapa se quitó (también pedido el 5 dic 2026). Cada capa tiene su propio icono (sin imágenes remotas: SVG o divIcon):

- **Refugios y cabañas:** `tourism=alpine_hut`, `tourism=wilderness_hut`, `amenity=shelter`. En el popup: nombre, altitud, si está guardado, teléfono o web si los hay.
- **Fuentes y agua:** `amenity=drinking_water`, `natural=spring`, `amenity=fountain` con agua. Indicar si es potable (`drinking_water=yes/no`) cuando el dato exista y avisar de que no está garantizado.
- **Aparcamientos:** `amenity=parking`.
- **Miradores:** `tourism=viewpoint`.
- **Teleféricos y remontes:** `aerialway=*`.
- **Cumbres con nombre:** `natural=peak` con nombre y altitud.

Los datos se descargan de OpenStreetMap con la API de Overpass, con un script, para la caja de Picos y Liébana (aprox. lat 43.05–43.35, lon −5.15 a −4.55). Se guardan en `data/capas/` y van **dentro de la app** para que funcionen sin cobertura. El script se puede volver a ejecutar para actualizarlas. Atribución obligatoria: «© colaboradores de OpenStreetMap».

- **Pueblos** (petición del usuario, 5 dic 2026): `place=town|village|hamlet` con nombre, con el nombre siempre visible sobre el mapa (las aldeas, solo al acercarse). En la lista y la ficha, «Sale de X · llega a Y» con el pueblo más cercano al inicio y al final (el Hotel del Oso cuenta como sitio si está a menos de 400 m).

En la ficha de cada ruta: **«En esta ruta»**, una lista de fuentes y refugios a menos de unos 150 m del trazado, con el km en el que aparecen. También se marcan en el perfil de altitud.

### 6.3 Mapas base

- **Satélite por defecto** (como pidió Manuel): **PNOA del IGN** (ortofoto de España, mejor que la de Esri en la zona), con **Esri World Imagery** como alternativa.
- **Topográfico IGN (MTN)**, el mapa de montaña de referencia en España, con curvas de nivel.
- **OpenTopoMap** (curvas de nivel) y **OpenStreetMap** (calles).
- URL, licencias y atribuciones comprobadas el 5 dic 2026: ver el README. Los términos de Esri quedan pendientes de verificar.

### 6.4 Modo offline

En gran parte de Picos no hay cobertura. Objetivo: que la app sea útil en plena ruta sin datos.

- La app, las rutas y las capas de montaña se guardan en caché al instalarla.
- Las teselas que se ven con conexión se guardan en caché (cache-first).
- Hecho así (fase 5): service worker propio (`src/sw.ts`, injectManifest). Las teselas se piden con CORS (todos los servidores lo permiten) para no guardar respuestas opacas, que ocupan mucho más. El mapa descargado va en una caché aparte que no caduca; sin conexión, los mapas descargados no piden zoom por encima de 15 (se amplían las de 15).
- Botón **«Descargar mapa de Picos»**: descarga una capa (preferiblemente topográfico IGN) para la caja de la zona entre zoom 10 y 15. Antes de empezar muestra cuántas teselas y MB son, con barra de progreso, descarga con pocas peticiones a la vez, se puede cancelar y permite borrar lo descargado. Respeta las condiciones del proveedor: no hacer descargas masivas de los servidores de OpenStreetMap (su política lo prohíbe expresamente) ni de OpenTopoMap.
- Pedir almacenamiento persistente (`navigator.storage.persist()`) y mostrar cuánto ocupa.
- Indicador visible de «Sin conexión · usando mapa guardado».
- Tener en cuenta los límites de iOS: el almacenamiento solo es estable si la app está instalada en la pantalla de inicio. Explicarlo en la pantalla de ayuda.
- Alternativa para estudiar más adelante: un archivo PMTiles de la zona alojado con la app.

### 6.5 «Iniciar ruta» y «Dónde estoy» (obligatorio)

Petición expresa del usuario (5 dic 2026): tiene que haber un botón **«Iniciar ruta»** y se tiene que ver **en tiempo real** cómo nos movemos por la ruta.

- Botón **«Iniciar ruta»** bien visible en la ficha de cada ruta. Activa el GPS, centra el mapa en la posición y la va siguiendo. Se puede parar («Terminar»).
- Fuera de una ruta, un botón «Dónde estoy» en el mapa que activa el GPS (`watchPosition`): punto azul con círculo de precisión. El GPS funciona sin datos.
- Mantener la pantalla encendida mientras la ruta está iniciada si el navegador lo permite (Wake Lock).
- Con una ruta seleccionada, se calcula el punto más cercano del trazado y se muestra: **km hechos y km que quedan, desnivel que queda (+/−), tiempo estimado restante y próxima fuente o refugio por delante**.
- Aviso si te alejas más de unos 100 m del trazado.
- Hecho así (5 dic 2026, tras decir el usuario que lejos de la ruta quedaba «cutre»): al iniciar, la tarjeta entra con animación y un aviso; lejos de la ruta se encuadra la ruta y tu posición con una línea de puntos al inicio, «Cómo llegar al inicio» y «Ver simulación» (recorre la ruta con posiciones falsas). En la ruta, lo andado en gris y barra de progreso. Los km de la tarjeta se escalan a la distancia real (el trazado simplificado mide algo menos).
- El tiempo restante se estima con el ritmo real del grupo (calculado de sus GPX, en llano y en subida o bajada), no con una fórmula genérica.
- Más adelante (6.7, obligatorio): con la ruta iniciada, enseñar (si está encendido) las fotos de otros años al pasar por donde se hicieron. Dejar la vista de «ruta iniciada» preparada para añadir avisos de cercanía.

### 6.6 Características de cada ruta (pendiente, obligatorio)

Petición expresa del usuario (5 dic 2026), para hacer más adelante: mostrar las **características de cada ruta** de un vistazo, en la lista y en la ficha. Por ejemplo: hay cabaña o refugio, hay fuentes, etc.

- Lo que sale de OpenStreetMap se calcula solo (fuentes y refugios a menos de 150 m, ver 6.2): etiquetas tipo «💧 3 fuentes · 🛖 1 refugio».
- Lo que no sale de OSM (sombra, río, apta para perros, con niños, pasos expuestos…) irá como campo `caracteristicas` en `data/rutas.json`, que rellena el usuario. No inventar.
- Preguntar al usuario la lista de características que quiere antes de hacerlo.
- El usuario la va a preparar **con el resto del grupo**. Recordárselo al acabar cada fase hasta que la traiga.

### 6.7 Fotos situadas en la ruta (pendiente, obligatorio)

Petición expresa del usuario (5 dic 2026): poder **añadir fotos a cada ruta y ver exactamente en qué punto de la ruta se hicieron**. El viaje se repite cada año y la idea es seguir usándolo durante décadas («cuando tenga 30 años más»): las fotos son un archivo para mucho tiempo, no un adorno.

**Cómo situar cada foto en la ruta** (en este orden):

1. **GPS de la foto** (EXIF `GPSLatitude/GPSLongitude`): se busca el punto más cercano del trazado y se guarda su **km**. Si está a más de ~200 m, se marca como «fuera de la ruta» y se pone en su sitio real, no pegada al trazado.
2. **Hora de la foto** (EXIF `DateTimeOriginal`) contra los tiempos del GPX, **solo si la foto es de la misma salida que el GPX** (mismo día). Ojo con la zona horaria: el EXIF no la suele llevar; se toma Europe/Madrid.
3. **A mano**: si no hay ni GPS ni hora útil, se coloca tocando el perfil o el mapa.

**Qué se ve en la app:**

- Icono de cámara en el mapa en el punto de cada foto y marca en el perfil de altitud (como las fuentes).
- En la ficha, un apartado **«Fotos»**: galería ordenada por km y **agrupada por año** (2025, 2026…). Al abrir una: la foto grande, «km 6,3 · 1.349 m · 9 nov 2023» y quién la hizo si se sabe, y el mapa salta a ese punto.
- **Mismo sitio, otros años**: al abrir una foto, enseñar las fotos de otros años hechas a menos de ~50 m. Es lo que da sentido al archivo a largo plazo.
- **Las fotos son una capa más que se enciende y se apaga** (aclaración del usuario, 5 dic 2026), igual que pueblos y fuentes: interruptor «Fotos» en «Qué ver en el mapa». Puede haber miles de fotos, así que el mapa no se puede llenar: agrupar las cercanas en un solo icono con el número (p. ej. «12») que se abre al acercarse, y no enseñar ninguna si la capa está apagada. Lo esencial es **saber dónde se hizo cada foto** en la ruta y en el mapa.
- **Fotos mientras se anda** (petición del usuario, 5 dic 2026): con la ruta iniciada (6.5), al acercarte a un sitio donde se hizo una foto otro año, te puede salir esa foto (aviso discreto con la miniatura, sin tapar el mapa; a ~30–50 m del punto). **Opcional**: solo si la capa de fotos está encendida, y con su propio interruptor para quitar los avisos.
- **«Repetir la foto»** (curiosidad, **no obligatorio usarlo**): si un año apetece, desde una foto antigua se puede hacer otra igual en el mismo sitio y compararlas (antes / después con una barra deslizante). Es una opción de cada foto, nunca algo que la app pida. Forma sencilla: enseñar la antigua a pantalla completa como guía y emparejar la nueva por posición; la cámara con la antigua semitransparente encima, solo si la web lo permite bien.

**Dónde se guardan (decisión pendiente, preguntar antes de hacerlo):**

- *Opción A, sin cuentas (se puede hacer antes de la fase 6):* el usuario pasa las fotos a Claude Code, un script las coloca en la ruta, crea dos copias ligeras (miniatura ~400 px y grande ~1.600 px, WebP o JPEG) y guarda los datos en `data/fotos.json`. **Quitar todo el EXIF de las copias** (GPS incluido: el km ya está calculado). Límite práctico de GitHub Pages: ~1 GB por repositorio, unas 2.000–3.000 fotos con copias ligeras.
- *Opción B, con cuentas (fase 6):* cada uno sube fotos desde el móvil, en la ruta o después. Necesita almacenamiento (p. ej. Supabase Storage en la UE) y revisar los límites del plan gratuito.
- **Dudas del usuario (6 dic 2026):** «no quiero que se me apelmace todo»; son unas 20 personas y cada una tiene muchas fotos; no quiere que salgan las de todos ni fotos por todo el mapa. Ideas suyas: que cada uno suba solo las fotos que quiera; ver las mías o las que yo elija; que sea una opción que se activa, quizá solo dentro de una ruta.
- **Propuesta de Claude (6 dic 2026, pendiente de que el usuario decida):**
  - Las fotos viven **dentro de la ruta**: en la ficha, una tira de miniaturas ordenadas por km. Al tocar una se ve grande con su punto en el mapa y en el perfil. En el mapa general no sale ninguna; la capa «Fotos» viene apagada y, encendida, solo enseña las de la ruta abierta, agrupadas.
  - **Elegidas:** cada persona sube solo las que quiera (sin tope, decidido el 6 dic 2026). Al subir, la app saca el sitio de la foto (GPS o la hora frente al GPX) y la achica; los originales se quedan en el móvil de cada uno.
  - **Filtros:** por año, por persona, «solo las mías».
  - **Subir desde la app** necesita que cada uno entre con su nombre (fase 6, cuentas) y un almacén privado del grupo (p. ej. Supabase, ~1 GB gratis ≈ 5.000 fotos achicadas), así las fotos no son públicas.
  - Alternativa más simple sin cuentas: una persona recoge las mejores y se publican con la web, pero serían **públicas**.
- **Decidido por el usuario (6 dic 2026):**
  - **Solo para el grupo**, no públicas («no quiero que las vea todo el mundo»).
  - **Cada uno elige y sube sus fotos** desde la app; nunca se vuelcan todas automáticamente («se vuelve un descontrol»).
  - **Sin límite** de fotos por persona.
  - Así que hace falta la opción de subir desde la app: cuentas (fase 6) más un almacén privado (p. ej. Supabase). Las fotos van con la fase 6, no esperan a la 7.
- **Cómo se hace (decidido el 6 dic 2026, fase 6 adelantada para las fotos):**
  - **Supabase**, proyecto en la UE. La cuenta la crea el usuario. La URL y la clave pública («anon/publishable») van en el código: son públicas por diseño y la seguridad la ponen las reglas por fila (RLS). La clave secreta («service_role») **nunca** va al repositorio ni a la app.
  - **Entrar:** correo, nombre y contraseña, más un **código del grupo** que el usuario pasa por WhatsApp. Sin código, la cuenta no ve ni sube nada. El código no está en el repositorio: se guarda en una tabla sin acceso y lo comprueba la función `unirse_al_grupo`. Elegido por el usuario frente a «tú das de alta a cada uno» y «enlace por correo». Se quita la confirmación por correo, porque el plan gratis manda muy pocos correos; la protección la da el código.
  - **Datos:** tablas `miembros` y `fotos` (ruta, km, lat, lon, fecha, cómo se situó: gps, hora o a mano, autor), almacén privado `fotos` con una carpeta por persona. Esquema en `supabase/esquema.sql`.
  - **Al subir**, en el móvil:
    - se lee el EXIF (GPS y hora) con un lector propio, sin librería;
    - se sitúa en la ruta por GPS; si no hay GPS, por la hora frente al GPX (solo vale si es del mismo día del GPX) o a mano tocando el perfil;
    - se achica (~1600 px y una miniatura de ~400 px) y se sube.
  - **Ojo, iPhone:** Safari puede quitar la ubicación de las fotos al subirlas desde la web, así que el modo «a mano» es imprescindible. Idea para luego: con la ruta iniciada, guardar en el móvil el recorrido con horas para situar por hora las fotos de ese día.
- **Pedido el 6 dic 2026, que no se pause:** «es una cosa que usamos una vez al año», no puede bloquearse tras una semana sin uso. El plan gratis de Supabase pausa a los 7 días sin actividad y se puede restaurar 90 días. Hace falta un «despertador» o un servicio que no se pause. Idea del usuario: que al hacer la ruta salgan las pocas fotos (unas 4) que ha subido cada uno.
- **Pedido el 6 dic 2026, administrador:** la cuenta del usuario manda sobre las demás: borrar fotos de cualquiera (p. ej. si alguien sube 200), quitar gente del grupo y meter gente (cambiar el código). «Para que haya algo de control.»
- **Hecho así (6 dic 2026):**
  - **Despertador:** `.github/workflows/despertador.yml`, una tarea de GitHub cada 3 días que llama a la función `despertar()` de Supabase con la clave pública; así el proyecto nunca pasa 7 días sin uso. GitHub apaga las tareas programadas tras 60 días sin cambios en el repositorio, así que la propia tarea se vuelve a activar cada vez. Si la URL o la clave están vacías en `src/config.ts`, no hace nada.
  - **Administrador:** columna `miembros.admin`; el usuario se la pone a su cuenta a mano en el editor SQL de Supabase (nadie puede ponérsela desde la app). En el menú, «Mi cuenta y fotos» → «Administrar el grupo»: espacio usado (fotos y MB de 1 GB, con barra), la gente del grupo con cuántas fotos tiene, «Borrar sus N fotos», «Quitar del grupo» (sus fotos se quedan) y «Cambiar el código». Todo con funciones de Supabase que comprueban que quien llama es administrador.
  - **Pedido el 6 dic 2026: al cambiar el código, todos menos el administrador se quedan fuera** y tienen que poner el código nuevo para volver («aquí el que manda soy yo»). Columna `miembros.dentro`: cambiar el código o quitar a alguien la pone a false (su cuenta y sus fotos se quedan); al poner el código bueno vuelve a true. La app lo comprueba al abrirla y al volver a ella, y entonces pide el código nuevo («El código del grupo ha cambiado»). No hace falta volver a poner correo y contraseña. Quitado de en medio un fallo: antes «Quitar del grupo» borraba la fila y, en cascada, sus fotos.
  - Espacio en el panel: «X MB de 1 GB gratis» (1 GB = 1.024 MB ≈ 5.000 fotos achicadas).
  - **Miedo del usuario a pasar de ~5.000 fotos (6 dic 2026):** no hay que rehacer nada. Con unas 400 fotos al año, 1 GB da para 10–12 años. Al acercarse al límite (el panel lo enseña): pagar Supabase Pro (~25 $/mes, 100 GB) o mover solo los archivos a otro almacén (p. ej. Cloudflare R2, 10 GB gratis) cambiando `src/fotos/fotos.ts`. Las fotos son JPEG normales en carpetas por persona y los datos una tabla sencilla: se pueden descargar y llevar a otro sitio.
  - **Pruebas:** `tests/e2e/fotos.spec.ts` usa un Supabase de mentira (`localStorage` `potes-tracker:supabase-pruebas`).
- **Privacidad:** el repositorio y la web son **públicos**. Fotos con caras de los amigos en un repo público es una decisión del grupo: preguntar antes. Alternativas: repo privado aparte para las fotos, o la opción B con acceso solo para el grupo.
- **Durar décadas:** los originales no viven solo en la app. La app guarda copias para verlas; los originales, en un sitio del grupo (disco, nube). Formato de datos sencillo y documentado (JSON con `ruta`, `km`, `lat`, `lon`, `fecha`, `autor`, `archivo`) para que se pueda migrar o exportar dentro de 30 años, aunque la app ya no exista.

### 6.8 Ruta en grupo: ver dónde va cada uno (pedido el 6 dic 2026)

Petición del usuario (6 dic 2026): varias personas inician la misma ruta y en el mapa sale **dónde está cada uno, con su nombre** («este está aquí, este está aquí…»). «Sería brutal.»

- **Lo controla el administrador** (la cuenta del usuario): un interruptor en «Administrar el grupo» para **encender o apagar la ruta en grupo** para todos. Apagado, la app funciona como ahora (cada uno con su cuenta, nadie ve a nadie). Palabras del usuario: «que yo sea el que dice sí o no… aquí el que manda soy yo».
- Necesita la cuenta del grupo (las mismas cuentas de las fotos, 6.7).
- **Propuesta de Claude, a confirmar con el usuario antes de hacerlo:**
  - Solo se comparte la posición **mientras tienes la ruta iniciada**; al pulsar «Terminar» se deja de compartir y se borra. Nunca en segundo plano ni fuera de una ruta.
  - Cada persona sale como un punto con su nombre (o iniciales) y un color; al tocarlo, «Ana · hace 2 min · km 6,3». Si alguien lleva rato sin dar señal, su punto sale apagado con «hace 25 min».
  - **En Picos casi no hay cobertura:** la posición de los demás solo llega cuando hay señal, así que siempre se enseña la última conocida con su hora. Sin cobertura, la app sigue funcionando igual para ti.
  - Cómo: Supabase (tabla `posiciones` con la última posición de cada uno, solo visible para miembros con el interruptor encendido); se manda cada ~30 s o cada ~50 m para no gastar batería ni datos.
  - Dudas para el usuario: ¿cada uno puede elegir no compartir aunque el interruptor esté encendido? ¿se ve a todos los que estén en cualquier ruta o solo a los de la misma ruta?

### 6.9 Cambiar nombres, quitar rutas y añadir o quitar fuentes y refugios desde la app (pedido el 12 dic 2026)

Petición del usuario (12 dic 2026), palabras suyas: «me gustaría que me dejaras editar los nombres de la ruta» y «poder añadir fuentes manualmente o quitar fuentes manualmente cuando vaya caminando por ahí… fuentes o refugios o cosas así… igual dentro de unos años hago una ruta y hay una fuente, o ya no hay una fuente, o hay un refugio, o ya no».

- **Cambia la decisión 1.2** («Renombrar» quitado de la app): el usuario, dueño del proyecto, ahora quiere poder cambiar los nombres desde la app.
- **Quitar rutas desde el móvil** (pedido el 12 dic 2026: «poder eliminar rutas desde mi móvil… en el panel de la izquierda… que pueda como arrastrar una ruta y eliminarla»). *(Hecho, 12 dic 2026: en la lista, el administrador arrastra la ruta a la izquierda y pulsa «Quitar»; en móvil y PC. Tabla `rutas_quitadas` en Supabase, que lee cualquiera y solo cambia el administrador; la app la guarda en el móvil para ir sin cobertura. No se borra el GPX; en «Administrar el grupo» → «Rutas quitadas» → «Recuperar».)*
- **Nombres:** los nombres de `data/rutas.json` son provisionales (12 dic 2026, sacados de dónde empieza y acaba cada GPX). Cambiarlos desde la app. *(Hecho, 12 dic 2026: el administrador arrastra la ruta a la izquierda en la lista → «Nombre». Tabla `nombres_rutas` en Supabase, que manda sobre `data/rutas.json`; copia en el móvil para ir sin cobertura.)*
- **Sitios a mano:** en plena ruta, «Añadir aquí una fuente / refugio / …» con la posición del GPS (o tocando el mapa), y marcar como «ya no está» uno que salga en el mapa (de OpenStreetMap o añadido a mano). Tiene que funcionar **sin cobertura**: se guarda en el móvil y se sube al volver la señal.
- Cómo (propuesta de Claude, a confirmar): en Supabase, tablas `nombres_rutas` y `sitios` (añadidos y quitados, con quién y cuándo); la app los mezcla con los de OSM. Los de OSM nunca se borran del archivo: se ocultan con una marca, por si fue un error.
- **Ampliado por el usuario (12 dic 2026):** no solo fuentes y refugios, **cualquier cosa de «Qué ver en el mapa»**: pueblos, refugios, fuentes, aparcamientos, miradores, teleféricos y cumbres. Añadir lo que no sale, quitar lo que ya no está y **cambiarlo si algo ha cambiado** (p. ej. el nombre). «Este mapa… es una cosa que has pillado de internet»: lo que ve el grupo en el monte manda.
- *(Hecho, 12 dic 2026, con la propuesta por defecto porque el usuario pidió «hazlo»: cualquiera del grupo con cuenta añade, renombra o marca «ya no está»; el administrador lo ve y lo deshace en «Administrar el grupo» → «Cambios en el mapa». Tabla `sitios` en Supabase (id puesto por el móvil, acciones `anadido` / `quitado` / `renombrado`), cola en el móvil (`potes-tracker:sitios-pendientes`) que se sube al volver la cobertura. Botón «＋ Añadir algo al mapa» en «Qué ver en el mapa» (se toca el mapa) y ＋ en la tarjeta de la ruta iniciada (usa el GPS). Los nombres de pueblos se pueden tocar. Las fuentes y refugios añadidos cuentan en «En esta ruta». Código: `src/grupo/sitios-a-mano.ts`, `src/ui/sitios-ui.ts`, `mezclar` en `src/map/capas-montana.ts`.)*
- **Dudas para el usuario:** ¿solo el administrador o cualquiera del grupo? (propuesta: cualquiera añade y marca «ya no está», y el administrador puede deshacerlo; los nombres, solo el administrador). ¿Qué tipos además de fuente y refugio (aparcamiento, mirador, peligro…)?

---

## 7. Diseño

- **Pensada primero para el móvil**: mapa a pantalla completa con **tarjetas de las rutas abajo** que se pasan con el dedo (la del centro se destaca en el mapa; al tocarla se abre la ficha a pantalla completa) y un botón **☰** arriba a la izquierda para el menú (rutas, qué ver, mapa sin conexión). El «atrás» del móvil cierra la ficha o el menú. Lo eligió el usuario el 5 dic 2026: el panel inferior deslizable le parecía «cutre». En PC, panel lateral a la izquierda como en el prototipo.
- Pedido el 5 dic 2026: en el móvil, sin botones + y − (zoom con los dedos); el menú ☰ sale **desde la izquierda** (cajón con velo oscuro; tocar fuera lo cierra) y dentro va en **apartados plegables** (`<details>`: Rutas abierto, Qué ver y Mapa sin conexión cerrados; se recuerda en localStorage `potes-tracker:secciones`). - Pedido el 5 dic 2026 (segunda tanda): fuera del mapa el botón de capas (el tipo de mapa se elige en el menú, apartado **«Tipo de mapa»**, con radios), la escala y la «i». Sobre el mapa solo quedan ☰ y «Dónde estoy» (+ y − solo en PC).
- Créditos de los mapas (obligatorios por licencia: IGN CC BY 4.0, Esri, OSM): **solo en el menú, en «Tipo de mapa»** (6 dic 2026, a petición del usuario; antes salían unos segundos sobre el mapa). No quitarlos de ahí.
- iPhone con la app instalada (iOS 26), franja vacía abajo (WebKit 301108). Historia: 1) estirar `#mapa` con `screen.height` no sirvió; 2) franja verde y fundidos «a propósito» no gustaron al usuario (6 dic 2026: «hazme el mapa de pantalla completa»). 3) Arreglo actual (6 dic 2026): `html, body { height: 100vh }` con `display-mode: standalone` — si la página mide justo el hueco corto, iOS la deja corta; más alta (100vh incluye la barra de estado), iOS la estira en ~1 s. Fuente: github.com/LivingSparks10/ios-pwa-status-bar-gap (MIT). Sin franja verde ni fundidos: el mapa llega a los bordes. **Confirmado por el usuario en su iPhone el 6 dic 2026 («Está genial»).** No volver a poner franjas ni fundidos. (Salida de reserva si un iOS futuro lo rompe: `apple-mobile-web-app-status-bar-style` = `default`, que obliga a reinstalar la app.)
- La app busca versión nueva al volver a ella y cada 30 min, y se recarga sola; al final del menú pone «Versión <commit> · <fecha>» para saber cuál tiene el móvil.
- Pedido el 6 dic 2026: **quitar «Solo esta»** de la ficha (el usuario, dueño del proyecto, lo pide aunque venga del prototipo de Manuel: ya se hace con las casillas de la lista). Y **con una ruta iniciada, el resto de rutas desaparecen del mapa** (vuelven al terminar). *(Hecho, 6 dic 2026: `CapaRutas.soloRuta`.)*
- Pedido el 6 dic 2026: **perfil de altitud en el móvil con el punto moviéndose en el mapa**, como en PC (al recorrer la gráfica se mueve el punto por la ruta). En el móvil la ficha tapa el mapa, así que: desde la ficha, «Ver perfil en el mapa» (o tocar el perfil) cierra la ficha y deja el perfil en una barra abajo sobre el mapa, en lugar de las tarjetas, con la ruta encuadrada encima; al pasar el dedo por la gráfica se mueve el punto. × o «atrás» vuelve a la ficha. *(Hecho, 6 dic 2026: `src/ui/perfil-mapa.ts`; el panel le cede su entrada del historial con `cederHistoria`.)*
- Pedido el 6 dic 2026: **ver el perfil de altitud con la ruta iniciada**. Botón «Perfil» en la tarjeta de la ruta iniciada que abre la barra del perfil sobre el mapa; en la gráfica, un punto azul «Estás aquí» que avanza con el GPS (también en el perfil de la ficha en PC). Cerrar la barra deja el mapa (no vuelve a la ficha). *(Hecho, 6 dic 2026.)*
- Pedido el 6 dic 2026: **nada de créditos sobre el mapa**; solo en el menú, «Tipo de mapa» (el usuario lo pide tras verlos tapar el mapa). Y **mapa a pantalla completa de verdad en el iPhone**: quitar la franja verde y los fundidos; arreglo `html, body { height: 100vh }` con la app instalada (la página más alta que el hueco corto hace que iOS la estire).
- Pedido el 12 dic 2026: **poder quitar las tarjetas de abajo en el móvil** y ver todas las rutas **sin ninguna destacada** («si no siempre tengo alguna seleccionada y me sale todo el panel abajo que no quiero»). Botón redondo ⌄ encima de las tarjetas para ocultarlas; queda una pastilla «Rutas ⌃» abajo para volver a sacarlas. Se recuerda (`potes-tracker:tarjetas-ocultas`). El aviso «No hay rutas a la vista» también se quita con una × (12 dic 2026).
- Pedido el 12 dic 2026: en el móvil, **tocar una ruta en el mapa saca su tarjeta abajo** (km, fuentes, refugios, de dónde sale y a dónde llega) y la destaca, aunque las tarjetas estuvieran ocultas; tocar la tarjeta abre la ficha. En PC sigue abriendo la ficha directamente (`CapaRutas.alTocar`).
- **Pedido el 12 dic 2026: el ordenador (portátil) igual de limpio que el móvil.** «Todos los cambios que te he pedido en el móvil… también en la versión ordenador.» En PC se quedan + y −; fuera cualquier botón de capas sobre el mapa; panel de la izquierda con los apartados plegables; quitar rutas también desde el PC. **Regla a partir de ahora: cada cambio del móvil se hace y se prueba también en PC, salvo que el usuario diga lo contrario.** *(Hecho, 12 dic 2026: en PC el panel se oculta con « (arriba a la derecha del panel) y vuelve con ☰ o al tocar una ruta; se recuerda (`potes-tracker:panel-pc-oculto`). El botón redondo de «Dónde estoy», que el usuario llamaba «el de las capas», ya no sale en PC salvo con una ruta iniciada. Quitar rutas arrastrando, también en PC.)*
- Respetar las convenciones de Manuel: colores por ruta, halo blanco, bolitas verde y roja, ficha con ×.
- Botones de 44 px como mínimo, que se usan con guantes y al sol: buen contraste.
- Todo en español, con números y fechas en formato español (10,8 km; 3 ago 2025).

---

## 8. Fases

Cada fase termina con la app funcionando, probada en el navegador y desplegada.

1. **Base del proyecto:** Vite + TS, Leaflet, capas base, Hotel del Oso, despliegue en GitHub Pages. *(Hecha)*
2. **Módulo GPX y rutas:** parser, limpieza, tests con los valores de la sección 5, script de preparación y las dos rutas de ejemplo dibujadas. *(Hecha)*
3. **Todo lo del prototipo de Manuel** (sección 1.1), con la lista, la ficha, el perfil y el punto que se mueve en el mapa. *(Hecha)*
4. **Logística y capas de montaña** (6.1, 6.2, 6.3), con pueblos y el panel «Qué ver en el mapa». *(Hecha)*
5. **Offline, «Iniciar ruta» y «Dónde estoy»** (6.4, 6.5) y app instalable. *(Hecha)* Pendiente: probarla en un móvil de verdad en la montaña.
6. **Cuentas (más adelante, se decidirá entonces):** lo que pidió Manuel era correo, nombre de usuario y contraseña. La propuesta era Supabase en región UE, con reglas por fila. Daría marcar rutas hechas, comentarios y fotos. Antes de empezar: revisar el plan gratuito (los proyectos se pausan tras una semana sin uso), el envío de correos y el RGPD.
6b. **Ruta en grupo** (6.8): ver dónde va cada uno, con un interruptor del administrador. Pedido el 6 dic 2026; después de las fotos.
6c. **Nombres de rutas y sitios a mano** (6.9): cambiar nombres desde la app y añadir o quitar fuentes y refugios mientras se anda. Pedido el 12 dic 2026.
7. **Características y fotos (obligatoria)** (6.6, 6.7), con las fotos como capa que se enciende y se apaga, y como opciones las fotos al pasar por su sitio y «Repetir la foto»: cuando el usuario traiga la lista de características acordada con el grupo. Fotos decididas el 6 dic 2026: privadas del grupo, cada uno sube las que elige y sin límite; se hacen junto con las cuentas de la fase 6.

---

## 9. Cómo trabajar en este proyecto

- **Prueba cada cambio en un navegador real** (servidor de Vite y comprobación visual o con Playwright), en ancho de móvil y de PC. El prototipo anterior se entregó varias veces sin probar.
- Commits pequeños y con mensajes claros en español.
- No elimines funciones de la sección 1.1 sin preguntar.
- No inventes datos de las rutas (nombres, aparcamientos, notas). Lo que falte se apunta en «Pendiente» en el README y se pregunta al usuario.
- **Cuando el usuario pida añadir una ruta:** copiar el GPX a `data/gpx/`, añadir la entrada en `data/rutas.json` con los datos que dé el usuario (preguntar el nombre si no lo da), elegir un color que se distinga de las demás, ejecutar el script de preparación, comprobar la ruta en el navegador y hacer commit.
- Mantén un README con: cómo añadir una ruta, cómo actualizar las capas y cómo desplegar.

---

## 10. Pendiente de datos

- **Rutas de Manuel (recibidas el 12 dic 2026):** 21 GPX en «Rutas Potes.rar». Añadidas 20 a la app con **nombres provisionales** sacados de dónde empiezan y acaban (pueblo o cumbre más cercanos). Falta que el usuario confirme o cambie los nombres (ver 6.9).
  - **Sin añadir:** `activity_20728079931.gpx` (18 oct 2025, 12,8 km): está en la **Sierra de Guadarrama** (40,76 N, −4,05), no en Picos. Preguntar si se quiere.
  - **Salidas partidas en varios GPX** el mismo día: 3 nov 2024 (Hotel del Oso → Congarna y Congarna → Potes), 3 ago 2025 (La Quintana → Macondíu → Sagrado Corazón → Argüébanes; la última es la de +3 / −1.636 m) y 4 ago 2025 (Fuente Dé alto → Horcados Rojos y vuelta). Preguntar si se juntan en una sola ruta.
  - Las que empiezan a ~1.750–1.850 m cerca de Fuente Dé parecen subir en teleférico: confirmar.
- Para cada ruta: aparcamiento, cómo se sube, final, cómo se vuelve, dificultad, época y notas.
