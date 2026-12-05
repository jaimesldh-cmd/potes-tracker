# Potes Tracker

App de rutas de senderismo del grupo en Liébana y Picos de Europa, con base en el Hotel del Oso (Cosgaya).

- **App publicada:** https://jaimesldh-cmd.github.io/potes-tracker/
- **Referencia del proyecto:** [`CLAUDE.md`](CLAUDE.md), con las decisiones, las fases y lo que pidió Manuel.

## Estado

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Base: Vite + TypeScript, Leaflet, mapas base, Hotel del Oso, despliegue | Hecha |
| 2 | Módulo GPX y rutas | Pendiente |
| 3 | Todo lo del prototipo de Manuel | Pendiente |
| 4 | Logística y capas de montaña | Pendiente |
| 5 | Offline, «Dónde estoy» e instalable | Pendiente |
| 6 | Cuentas | Más adelante |

## Desarrollo

Hace falta Node.js 20.19 o posterior.

```bash
npm install            # instala las dependencias
npm run dev            # servidor local en http://localhost:5173/potes-tracker/
npm run build          # comprueba los tipos y compila en dist/
npm test               # pruebas unitarias (Vitest)
npx playwright install chromium   # solo la primera vez
npm run test:e2e       # pruebas en navegador, en móvil y en PC (necesitan conexión)
```

Las pruebas en navegador compilan la app, la sirven con `vite preview` y guardan capturas en `tests/capturas/` (no se suben al repositorio).

## Despliegue

Cada push a `main` ejecuta el workflow `.github/workflows/desplegar.yml`: instala, pasa las pruebas unitarias, compila y publica `dist/` en GitHub Pages.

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

## Cómo añadir una ruta

Las rutas no se añaden desde la app: se cargan en el proyecto y se publican. Lo más fácil es pedírselo a Claude Code en esta carpeta, por ejemplo: «Añade esta ruta: /ruta/al/archivo.gpx, se llama Subida a Peña Oviedo».

Los pasos que se siguen (el script de preparación llega en la fase 2):

1. Copiar el GPX a `data/gpx/`.
2. Añadir su entrada en `data/rutas.json` (nombre, color y, si se conocen, logística, dificultad, época y notas).
3. Ejecutar el script de preparación.
4. Comprobar la ruta en el navegador y publicar (commit y push a `main`).

## Cómo actualizar las capas de montaña

Disponible a partir de la fase 4.

## Pendiente

- **Rutas:** la lista con su nombre real. Manuel tiene 21 GPX en su prototipo; hay que pedírselos.
- **Por cada ruta:** aparcamiento, cómo se sube, final, cómo se vuelve, dificultad, época y notas.
- **Nombres provisionales por confirmar:**
  - `activity_12665842590.gpx`: «Fuente Dé → Cosgaya».
  - `activity_17450396465.gpx`: «… → Potes» (¿desde Santo Toribio?).
- **Esri World Imagery:** verificar sus términos de uso.
- **Icono de la app:** el actual es provisional.
