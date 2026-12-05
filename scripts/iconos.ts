/**
 * Genera los iconos PNG de la app a partir de public/favicon.svg (con el Chromium de
 * Playwright). Uso: npx tsx scripts/iconos.ts. Los PNG se suben al repositorio.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(raiz, 'public/favicon.svg'), 'utf8');
const carpeta = join(raiz, 'public/iconos');
mkdirSync(carpeta, { recursive: true });

// «maskable»: el sistema recorta en círculo o cuadrado; el dibujo va en el 80 % central.
const iconos = [
  { archivo: 'icono-192.png', lado: 192, margen: 0, fondo: 'transparent' },
  { archivo: 'icono-512.png', lado: 512, margen: 0, fondo: 'transparent' },
  { archivo: 'icono-maskable-512.png', lado: 512, margen: 0.1, fondo: '#1f3d2b' },
  { archivo: 'apple-touch-icon.png', lado: 180, margen: 0, fondo: '#1f3d2b' },
];

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const { archivo, lado, margen, fondo } of iconos) {
  await pagina.setViewportSize({ width: lado, height: lado });
  const dentro = Math.round(lado * (1 - 2 * margen));
  // En iOS el icono no lleva transparencia ni esquinas propias: se quitan las redondeadas.
  const sinEsquinas = fondo !== 'transparent' ? svg.replace('rx="14"', 'rx="0"') : svg;
  await pagina.setContent(
    `<body style="margin:0;background:${fondo};display:grid;place-items:center;width:${lado}px;height:${lado}px">` +
      `<div style="width:${dentro}px;height:${dentro}px">${sinEsquinas.replace('<svg ', `<svg width="${dentro}" height="${dentro}" `)}</div></body>`,
  );
  await pagina.screenshot({ path: join(carpeta, archivo), omitBackground: fondo === 'transparent' });
  console.log(`✓ public/iconos/${archivo}`);
}
await navegador.close();
