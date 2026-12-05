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

/** Abre «Tipo de mapa» en el menú (en móvil, abriendo antes el menú ☰). */
async function abrirSelector(page: Page) {
  const panel = page.locator('#panel');
  if (!(await panel.evaluate((e) => e.classList.contains('panel--abierto'))) && (await page.getByRole('button', { name: 'Abrir el menú' }).isVisible())) {
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }
  const d = page.locator('details[data-plegable="mapa"]');
  if ((await d.getAttribute('open')) === null) await d.locator('summary').click();
  await expect(page.getByRole('radio', { name: 'Satélite (Esri)' })).toBeVisible();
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

test('«Tipo de mapa» cambia entre los cinco mapas, enseña los créditos y recuerda la elección', async ({ page }) => {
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
      await expect(page.locator('.tipo-mapa__creditos')).toContainText(atribucion);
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
    // Sin + / −: se acerca con los dedos.
    await expect(page.getByRole('button', { name: 'Acercar' })).toBeHidden();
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

  // Sin escala, sin botón de capas y sin «i»: los créditos se ven al abrir y se van solos.
  await expect(page.locator('.leaflet-control-scale')).toHaveCount(0);
  await expect(page.locator('.leaflet-control-layers')).toHaveCount(0);
  const creditos = page.locator('.leaflet-control-attribution');
  await expect(creditos).toContainText('OpenStreetMap');
  await expect(creditos).toHaveClass(/creditos--oculto/, { timeout: 10_000 });
  await expect(creditos).toBeHidden();

  // Los botones del mapa miden al menos 44 px.
  const botones = info.project.name === 'pc' ? ['Acercar', 'Alejar', 'Dónde estoy'] : ['Dónde estoy'];
  for (const nombre of botones) {
    const b = await page.getByRole('button', { name: nombre }).boundingBox();
    expect(b!.width).toBeGreaterThanOrEqual(44);
    expect(b!.height).toBeGreaterThanOrEqual(44);
  }
});
