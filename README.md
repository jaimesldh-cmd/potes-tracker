# Potes Tracker

App de rutas de senderismo del grupo en Liébana y Picos de Europa, con base en el Hotel del Oso (Cosgaya).

- **App publicada:** https://jaimesldh-cmd.github.io/potes-tracker/
- **Referencia del proyecto:** [`CLAUDE.md`](CLAUDE.md), con las decisiones, las fases y lo que pidió Manuel.

## Estado

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Base: Vite + TypeScript, Leaflet, mapas base, Hotel del Oso, despliegue | Hecha |
| 2 | Módulo GPX y rutas | Hecha |
| 3 | Todo lo del prototipo de Manuel | Hecha |
| 4 | Logística, capas de montaña y pueblos | Hecha |
| 5 | Offline, «Iniciar ruta», «Dónde estoy» e instalable | Hecha |
| 6 | Cuentas | Más adelante |
| 7 | Características y fotos en cada ruta (obligatoria) | Pendiente |

## Desarrollo

Hace falta Node.js 20.19 o posterior.

```bash
npm install            # instala las dependencias
npm run rutas          # prepara las rutas (data/ → public/data/rutas.procesadas.json)
npm run dev            # prepara las rutas y abre http://localhost:5173/potes-tracker/
npm run build          # prepara las rutas, comprueba los tipos y compila en dist/
npm test               # pruebas unitarias (Vitest)
npx playwright install chromium   # solo la primera vez
npm run test:e2e       # pruebas en navegador, en móvil y en PC (necesitan conexión)
npx tsx scripts/iconos.ts   # vuelve a generar los iconos PNG desde public/favicon.svg
```

El service worker (lo que hace que funcione sin conexión) solo está en la versión compilada (`npm run build` y `npm run preview`), no en `npm run dev`.

Las pruebas en navegador compilan la app, la sirven con `vite preview` y guardan capturas en `tests/capturas/` (no se suben al repositorio).

## Despliegue

Cada push a `main` ejecuta el workflow `.github/workflows/desplegar.yml`: instala, pasa las pruebas unitarias, prepara las rutas, compila y publica `dist/` en GitHub Pages. El archivo `public/data/rutas.procesadas.json` se genera siempre a partir de `data/` y no se sube al repositorio.

Configuración necesaria en GitHub, una sola vez: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Mapas base

Comprobado el 5 dic 2026: las URL responden con teselas de la zona y las condiciones son las que se indican.

| Mapa | Servicio | Licencia y atribución | Notas |
|---|---|---|---|
| Satélite (PNOA · IGN), **por defecto** | WMTS `https://www.ign.es/wmts/pnoa-ma`, capa `OI.OrthoimageCoverage`, malla `GoogleMapsCompatible` | CC BY 4.0. Atribución «PNOA CC BY 4.0 scne.es» (licencia del IGN y GetCapabilities del servicio) | Uso libre y gratuito citando el origen |
| Satélite (Esri) | `server.arcgisonline.com/.../World_Imagery` | «Imágenes © Esri, Maxar, Earthstar Geographics…» | **Pendiente de verificar** los términos de uso: la página oficial no se pudo leer |
| Topográfico (MTN · IGN) | WMTS `https://www.ign.es/wmts/mapa-raster`, capa `MTN` | CC BY 4.0. Atribución «MTN CC BY 4.0 ign.es» | Candidato para el mapa descargable offline (fase 5) |
| Curvas de nivel (OpenTopoMap) | `https://{a,b,c}.tile.opentopomap.org/{z}/{x}/{y}.png` | CC BY-SA. «Datos © colaboradores de OpenStreetMap, SRTM · Estilo © OpenTopoMap» | No hacer descargas masivas. Zoom nativo hasta 17 |
| Calles (OpenStreetMap) | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | «© colaboradores de OpenStreetMap» | **Prohibido** descargar zonas para usar sin conexión (política de teselas de la OSMF) |

Si una capa no carga, la app muestra un aviso discreto y propone otra. El mapa elegido se recuerda en el dispositivo.

## Qué hace la app

- **Mapa** con satélite por defecto; el tipo de mapa se elige en el menú, en **«Tipo de mapa»**. Pin fijo del Hotel del Oso. Los créditos de los mapas están en el menú, en «Tipo de mapa».
- **En el móvil**: mapa a pantalla completa con las **tarjetas de las rutas abajo**. Al pasarlas con el dedo, el mapa enseña esa ruta; al tocar una, se abre su ficha a pantalla completa. El botón **☰** abre el menú desde la izquierda, con apartados que se abren y cierran (Rutas, Tipo de mapa, Qué ver en el mapa, Mapa sin conexión; se recuerda cuáles dejaste abiertos). Sin botones sobre el mapa salvo ☰ y «Dónde estoy»: ni + y − (se acerca con los dedos), ni botón de capas, ni escala, ni créditos. En la ficha, **«Ver el perfil sobre el mapa»** deja el perfil de altitud en una barra abajo: al pasar el dedo por la gráfica, el punto se mueve por la ruta (como al pasar el ratón en el ordenador). El «atrás» del móvil vuelve al mapa (o del perfil a la ficha). En PC, todo en el panel de la izquierda.
- **Rutas** de colores con halo blanco; bolita verde en el inicio y roja en el final («Inicio · nombre» / «Final · nombre» al pasar el cursor).
- **Lista** con casillas para mostrar u ocultar, «Todas», «Ninguna» y «N de M visibles». Las rutas ocultas se recuerdan en el dispositivo.
- **Ficha** al tocar una ruta (en el mapa o en la lista): fecha, longitud, desnivel, tiempo total, en movimiento y altitud, con × (o Escape) para cerrar.
- **Perfil de altitud**: al recorrerlo con el dedo o el ratón muestra km y altitud y mueve un punto sobre la ruta en el mapa. Con teclado, flechas izquierda y derecha.
- **«Ir al inicio»** e **«Ir al final»** con Google Maps, Waze, Apple Maps u otra app de Android (`geo:`). «Ir al inicio» lleva al aparcamiento si la ruta lo tiene.
- **De dónde sale y adónde llega** cada ruta («Sale de Fuente Dé · llega al Hotel del Oso»), con el pueblo más cercano. En las lineales, la distancia en línea recta entre inicio y final.
- **«Cómo se hace»** en la ficha: aparcamiento, cómo se sube, dónde se acaba, cómo se vuelve y notas. Solo sale si la ruta tiene esos datos.
- **Capas de montaña** de OpenStreetMap: pueblos, refugios y cabañas, fuentes, aparcamientos, miradores, teleféricos y cumbres. Se encienden y apagan en el panel, en **«Qué ver en el mapa»** y se recuerda la elección. Algunas solo salen al acercar el mapa.
- **Cambiar el mapa a mano** (con la cuenta del grupo, también sin cobertura): en «Qué ver en el mapa», **«＋ Añadir algo al mapa»** y tocar el sitio; en plena ruta, el botón **＋** de la tarjeta lo pone donde estás. Sirve para pueblos, refugios, fuentes, aparcamientos, miradores, teleféricos y cumbres. Al tocar cualquiera en el mapa (también el nombre de un pueblo): **«Cambiar nombre»** y **«Ya no está»**. Sin cobertura se guarda en el móvil y se sube al volver la señal. El administrador ve todos los cambios en «Administrar el grupo» → «Cambios en el mapa» y los puede deshacer. Lo de OpenStreetMap no se borra: se oculta.
- **Cambiar el nombre o quitar rutas** (administrador): en la lista, arrastrar la ruta a la izquierda: salen «Nombre» y «Quitar». Una ruta quitada desaparece para todos y se recupera en «Administrar el grupo» → «Rutas quitadas». Los nombres puestos en la app mandan sobre los de `data/rutas.json`.
- **En el ordenador**, el panel de la izquierda se oculta con **«** y vuelve con **☰**. Sobre el mapa solo + y −.
- **«En esta ruta»**: fuentes y refugios a menos de 150 m del camino, con el km, marcados también en el perfil. Al tocar uno se ve en el mapa. En la lista, etiquetas como «4 fuentes».
- **«Iniciar ruta»** en la ficha: enciende el GPS, el mapa te sigue y arriba sale una tarjeta con km hechos y que quedan, desnivel que queda, tiempo andando que queda (con el ritmo real del grupo, sacado de sus GPX) y la próxima fuente o refugio. Avisa si te alejas más de 100 m del camino. Lo ya andado se pinta en gris y una barra enseña cuánto llevas. Si estás lejos, se ve la ruta entera con una línea de puntos hasta el inicio, «Cómo llegar al inicio» y **«Ver simulación»**, que recorre la ruta de mentira para ver cómo será. La pantalla no se apaga (si el navegador lo permite) y, si el móvil cierra la página, al volver sigue iniciada. Las demás rutas desaparecen del mapa mientras tanto. El botón **«Perfil»** de la tarjeta enseña el perfil de altitud abajo, con un punto azul donde estás (en PC, en el perfil de la ficha). «Terminar» la para.
- **«Dónde estoy»**: botón del mapa con tu posición (punto azul y círculo de precisión). Si mueves el mapa deja de seguirte; vuelve a pulsarlo para centrar. El GPS funciona sin datos.
- **Sin conexión**: la app, las rutas y las capas se guardan en el móvil. Las teselas que ves con conexión también. En **«Mapa sin conexión»** se descarga el mapa de Picos (topográfico o satélite del IGN, zoom 10 a 15, unos 60 y 43 MB), con barra de progreso, cancelar y borrar. Sin conexión, arriba en el mapa pone «Sin conexión».
- **Instalable** en la pantalla de inicio, como una app.

## Cómo instalarla en el móvil

- **Android (Chrome):** abre la web, menú ☰ → «Mapa sin conexión» → **«Instalar la app»** (o menú ⋮ → «Instalar aplicación»).
- **iPhone (Safari):** botón Compartir → **«Añadir a pantalla de inicio»**. En iPhone es importante: si no está instalada, Safari puede borrar el mapa descargado.
- Antes de ir a la montaña: con wifi, descarga el mapa en «Mapa sin conexión». Las rutas ya van dentro.

## Cómo añadir una ruta

Las rutas no se añaden desde la app: se cargan en el proyecto y se publican. Lo más fácil es pedírselo a Claude Code en esta carpeta, por ejemplo: «Añade esta ruta: /ruta/al/archivo.gpx, se llama Subida a Peña Oviedo».

A mano:

1. Copia el GPX a `data/gpx/` (Garmin Connect → actividad → engranaje → «Exportar a GPX»).
2. Añade su entrada en `data/rutas.json`:
   ```json
   {
     "id": "subida-pena-oviedo",
     "nombre": "Subida a Peña Oviedo",
     "gpx": ["activity_123456789.gpx"],
     "color": "#2f9e44",
     "tipo": "circular"
   }
   ```
   - `id`: minúsculas, sin tildes, con guiones. No se puede repetir.
   - `color`: que se distinga de las demás rutas.
   - Opcionales: `tipo` (`circular`, `ida-y-vuelta`, `lineal`), `dificultad` (`fácil`, `media`, `difícil`), `epoca`, `logistica` y `notas` (formato en `CLAUDE.md`, sección 4). Si no se conocen, no se ponen: no hay que inventarlos.
3. Ejecuta `npm run rutas`. Comprueba el fichero, limpia el GPX y muestra la distancia, el desnivel y los tiempos. Si algo está mal, dice qué ruta y qué campo.
4. Compruébala con `npm run dev` y publica (commit y **Push origin** en GitHub Desktop).

### Cómo se limpian los GPX

El módulo `src/gpx` quita los puntos imposibles (más de 8 m/s), parte la ruta en tramos cuando hay un salto de más de 500 m sin puntos (teleférico, coche), detecta las pausas de 5 min o más, calcula el tiempo en movimiento (más de 0,3 m/s de media en ±10 s), suaviza la altitud (mediana de 5 puntos) con histéresis de 3 m para el desnivel y simplifica el trazado (Douglas-Peucker, 4 m). Los parámetros están calibrados con los dos GPX de ejemplo; los tests (`npm test`) comprueban los valores de referencia del `CLAUDE.md`.

Si un GPX trae varias versiones de la misma ruta en `gpx`, por ahora se usa la primera.

## Cómo actualizar las capas de montaña

Los datos se descargan de OpenStreetMap (API de Overpass) para Picos y Liébana y se guardan en `data/capas/capas.json`, que va dentro de la app. Para actualizarlos:

```bash
npm run capas            # todas las capas
npm run capas -- pueblos # solo una (pueblos, refugios, agua, aparcamientos, miradores, remontes, cumbres)
```

Después, `npm run rutas` (o `npm run dev`) recalcula de dónde sale cada ruta y qué fuentes y refugios tiene cerca. Hay que subir el cambio de `data/capas/capas.json`.

Datos © colaboradores de OpenStreetMap, licencia ODbL. Que una fuente aparezca no garantiza que tenga agua ni que sea potable.

## Fotos del grupo (Supabase)

Las fotos son privadas del grupo: hace falta una cuenta y el código del grupo. Se guardan en Supabase (plan gratis, 1 GB ≈ 5.000 fotos achicadas).

**Montarlo (una vez):**

1. En supabase.com, crear el proyecto (región UE) y quitar «Confirm email» (Authentication → Sign In / Providers → Email).
2. En el editor SQL de Supabase, pegar `supabase/esquema.sql` y ejecutarlo.
3. En el mismo editor, poner el código del grupo (no va en el repositorio, que es público):
   `insert into public.codigo_grupo (codigo) values ('EL-CODIGO');`
4. Copiar la URL del proyecto y la clave pública («anon» / «publishable») en `src/config.ts`. **Nunca** la clave «service_role» o «secret».
5. Crear tu cuenta en la app y hacerte administrador en el editor SQL:
   `update public.miembros set admin = true where id = (select id from auth.users where email = 'TU-CORREO');`

**Que no se pause:** la tarea `.github/workflows/despertador.yml` llama a Supabase cada 3 días.

**Administrar:** en el menú, «Mi cuenta y fotos» → «Administrar el grupo»: espacio usado, borrar fotos de alguien, quitar a alguien y cambiar el código. Al cambiar el código, todos menos el administrador se quedan fuera hasta que pongan el nuevo (sus fotos se quedan).

**Al cambiar `supabase/esquema.sql`:** volver a pegarlo entero en el editor SQL y pulsar «Run» (se puede ejecutar las veces que haga falta).

**Si se llena:** pagar Supabase Pro o mover los archivos a otro almacén. Las fotos son JPEG normales; no hay que rehacer nada.

## Pendiente

- **Probar en un móvil de verdad**, en la montaña: GPS, pantalla encendida y mapa sin conexión. Las pruebas automáticas simulan el GPS y la falta de red.
- **Alternativa para estudiar:** un archivo PMTiles de la zona alojado con la app, en lugar de descargar teselas.

- **Obligatorio, más adelante:**
  - **Características de cada ruta** (cabaña, fuentes…): la lista la decide el grupo. Ver `CLAUDE.md` 6.6.
  - **Fotos en cada ruta:** hecho lo principal (subir, situar en la ruta, verlas, administrador). Conectado a Supabase el 6 dic 2026 (ver «Fotos del grupo»). Más adelante: la capa «Fotos» en el mapa, las fotos al pasar por su sitio y «Repetir la foto». Ver `CLAUDE.md` 6.7.

- **Nombres y sitios desde la app** (idea del 12 dic 2026): cambiar los nombres de las rutas, quitar rutas desde el móvil y, andando, añadir o quitar fuentes, refugios y similares (funcionando sin cobertura). Ver `CLAUDE.md` 6.9.
- **Ruta en grupo** (idea del 6 dic 2026): varias personas inician la misma ruta y en el mapa sale dónde va cada uno, con su nombre. El administrador la enciende o la apaga para todo el grupo. Ver `CLAUDE.md` 6.8.

- **Rutas:** las 20 de Picos están en la app con **nombres provisionales** (de dónde empiezan y acaban). Falta confirmarlos. Ver `CLAUDE.md` 10.
- **Sin añadir:** `activity_20728079931.gpx` (18 oct 2025), que es de la Sierra de Guadarrama.
- **Por cada ruta:** aparcamiento, cómo se sube, final, cómo se vuelve, dificultad, época y notas.
- **Esri World Imagery:** verificar sus términos de uso.
- **Icono de la app:** el actual es provisional.
