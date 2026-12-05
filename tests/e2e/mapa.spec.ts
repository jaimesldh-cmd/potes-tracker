import { expect, test, type Page } from '@playwright/test';

const CAPTURAS = 'tests/capturas';

/** Espera a que haya teselas cargadas de un servidor concreto. */
async function esperarTeselas(page: Page, fragmentoUrl: string) {
  await expect
    .poll(
      () =>
        page.evaluate(
          (f) =>
            [...document.querySelectorAll<HTMLImageElement>('img.leaflet-tile-loaded')].filter((i) =>
              i.src.includes(f),
            ).length,
          fragmentoUrl,
        ),
      { timeout: 20_000 },
    )
    .toBeGreaterThan(3);
}

/** Abre el selector de mapas si está plegado (en PC se queda abierto al pasar el ratón). */
async function abrirSelector(page: Page) {
  const abierto = page.locator('.leaflet-control-layers-expanded');
  if ((await abierto.count()) > 0) return;
  // En PC se despliega al pasar el ratón; en móvil, al tocar el botón.
  await page.locator('.leaflet-control-layers').hover();
  if ((await abierto.count()) === 0) {
    await page.getByRole('button', { name: 'Cambiar de mapa' }).click({ timeout: 5_000 });
  }
  await expect(abierto).toHaveCount(1);
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('carga el mapa con satélite PNOA y el Hotel del Oso', async ({ page }, info) => {
  const errores: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));

  await page.goto('./');
  await expect(page).toHaveTitle('Potes Tracker');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  // En PC, la cabecera del panel; en móvil, el mapa a pantalla completa con el botón ☰.
  if (info.project.name === 'pc') await expect(page.getByRole('heading', { name: 'Potes Tracker' })).toBeVisible();
  else await expect(page.getByRole('button', { name: 'Abrir el menú' })).toBeVisible();

  // Pin del hotel con el nombre siempre visible.
  await expect(page.locator('.pin-hotel__nombre')).toHaveText('Hotel del Oso');
  await expect(page.locator('.pin-hotel__nombre')).toBeVisible();
  await expect(page.locator('.pin-hotel__nombre')).toBeInViewport();

  // Satélite PNOA por defecto, con su atribución.
  await esperarTeselas(page, 'pnoa-ma');
  await expect(page.locator('.leaflet-control-attribution')).toContainText('PNOA');

  await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-inicio.png` });
  expect(errores).toEqual([]);
});

test('el selector cambia entre los cinco mapas y recuerda la elección', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('./');
  const capas: [string, string, string][] = [
    ['Satélite (Esri)', 'arcgisonline', 'Esri'],
    ['Topográfico (MTN · IGN)', 'mapa-raster', 'MTN'],
    ['Curvas de nivel (OpenTopoMap)', 'opentopomap', 'OpenTopoMap'],
    ['Calles (OpenStreetMap)', 'tile.openstreetmap.org', 'OpenStreetMap'],
    ['Satélite (PNOA · IGN)', 'pnoa-ma', 'PNOA'],
  ];
  for (const [nombre, url, atribucion] of capas) {
    await test.step(nombre, async () => {
      await abrirSelector(page);
      await page.getByRole('radio', { name: nombre }).click({ timeout: 10_000 });
      await esperarTeselas(page, url);
      await expect(page.locator('.leaflet-control-attribution')).toContainText(atribucion);
    });
  }

  await abrirSelector(page);
  await page.getByRole('radio', { name: 'Topográfico (MTN · IGN)' }).click({ timeout: 10_000 });
  await page.reload();
  await esperarTeselas(page, 'mapa-raster');
});

test('avisa con discreción si un mapa no carga', async ({ page }) => {
  await page.route(/pnoa-ma/, (r) => r.abort());
  await page.goto('./');
  await expect(page.locator('.aviso')).toContainText('no está cargando bien');
});

test('panel: en móvil, menú ☰ a pantalla completa; en PC, lateral', async ({ page }, info) => {
  await page.goto('./');
  const panel = page.locator('#panel');
  const contenido = page.getByRole('heading', { name: 'Rutas', exact: true });

  if (info.project.name === 'movil') {
    await expect(contenido).toBeHidden();
    await expect(page.locator('.carrusel')).toBeVisible();
    const menu = page.getByRole('button', { name: 'Abrir el menú' });
    const caja = await menu.boundingBox();
    expect(caja!.width).toBeGreaterThanOrEqual(44);
    await menu.click();
    await expect(panel).toHaveClass(/panel--abierto/);
    await expect(contenido).toBeVisible();
    // Cajón desde la izquierda, sin tapar todo el mapa.
    const cajon = await panel.boundingBox();
    expect(cajon!.x).toBe(0);
    expect(cajon!.width).toBeLessThan(page.viewportSize()!.width);
    // Apartados plegables: «Rutas» abierto; los demás, cerrados hasta tocarlos.
    await expect(page.getByRole('checkbox', { name: /Mostrar Fuente Dé/ })).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Pueblos' })).toBeHidden();
    await page.getByRole('heading', { name: 'Qué ver en el mapa' }).click();
    await expect(page.getByRole('switch', { name: 'Pueblos' })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${CAPTURAS}/movil-menu.png` });
    // Tocar el mapa oscurecido también lo cierra.
    const ancho = page.viewportSize()!.width;
    await page.mouse.click(ancho - 8, 400);
    await expect(contenido).toBeHidden();
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
    await page.getByRole('button', { name: 'Volver al mapa' }).click();
    await expect(contenido).toBeHidden();
    // Sin + / −: se acerca con los dedos. La escala y la «i», abajo del todo, bajo las tarjetas.
    await expect(page.getByRole('button', { name: 'Acercar' })).toBeHidden();
    const escala = (await page.locator('.leaflet-control-scale').boundingBox())!;
    const tarjeta = (await page.locator('.carrusel__tarjeta').first().boundingBox())!;
    expect(escala.y).toBeGreaterThan(tarjeta.y + tarjeta.height - 2);
    // El «atrás» del móvil también lo cierra.
    await menu.click();
    await expect(contenido).toBeVisible();
    await page.goBack();
    await expect(contenido).toBeHidden();
  } else {
    const caja = await panel.boundingBox();
    expect(caja!.x).toBe(0);
    expect(caja!.width).toBe(360);
    await expect(contenido).toBeVisible();
    await expect(page.locator('.carrusel')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Abrir el menú' })).toBeHidden();
  }

  // Los créditos del mapa se pliegan en un botón «i» y se pueden volver a ver.
  const creditos = page.locator('.leaflet-control-attribution');
  await expect(creditos).toContainText('OpenStreetMap');
  await page.evaluate(() => window.potesTracker!.mapa.fire('dragstart'));
  await expect(creditos).toHaveClass(/creditos--plegado/);
  await page.getByRole('button', { name: 'Ver créditos del mapa' }).click();
  await expect(creditos).not.toHaveClass(/creditos--plegado/);

  // Los botones del mapa miden al menos 44 px (en PC, el de capas, antes de pasar el ratón).
  await page.mouse.move(0, 0);
  const botones = info.project.name === 'pc' ? ['Acercar', 'Alejar', 'Cambiar de mapa'] : ['Cambiar de mapa', 'Dónde estoy'];
  for (const nombre of botones) {
    const b = await page.getByRole('button', { name: nombre }).boundingBox();
    expect(b!.width).toBeGreaterThanOrEqual(44);
    expect(b!.height).toBeGreaterThanOrEqual(44);
  }
});
