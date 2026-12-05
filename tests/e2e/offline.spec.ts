import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Fase 5: la app funciona sin conexión y con el mapa de Picos descargado. */

test.use({ serviceWorkers: 'allow' });

// Tesela falsa (PNG de 1×1) para no descargar de verdad miles de teselas del IGN.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Abre un apartado plegable del menú si está cerrado. */
async function abrirSeccion(page: Page, titulo: string) {
  const d = page.locator('details.seccion', { has: page.getByRole('heading', { name: titulo }) });
  if ((await d.getAttribute('open')) === null) await d.locator('summary').click();
}

async function abrirPanel(page: Page, info: TestInfo) {
  if (info.project.name === 'movil' && !(await page.locator('#panel').evaluate((e) => e.classList.contains('panel--abierto')))) {
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }
}

test.beforeEach(async ({ context, page }) => {
  let pedidas = 0;
  await context.route(/www\.ign\.es\/wmts\//, (r) => {
    pedidas++;
    return r.fulfill({ status: 200, body: PNG, headers: { 'content-type': 'image/png', 'access-control-allow-origin': '*' } });
  });
  (page as Page & { pedidas?: () => number }).pedidas = () => pedidas;
  await page.goto('./');
  // Esperar a que el service worker controle la página.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }));
    }
  });
});

test('es instalable: manifiesto e iconos', async ({ page }) => {
  const manifiesto = await page.evaluate(async () => {
    const href = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
    return (await fetch(href)).json();
  });
  expect(manifiesto.name).toBe('Potes Tracker');
  expect(manifiesto.display).toBe('standalone');
  expect(manifiesto.icons.map((i: { sizes: string }) => i.sizes)).toEqual(['192x192', '512x512', '512x512']);
});

test('descarga el mapa de Picos y, sin conexión, se ve con las rutas', async ({ page, context }, info) => {
  test.setTimeout(180_000);
  await abrirPanel(page, info);
  await abrirSeccion(page, 'Mapa sin conexión');
  const fila = page.locator('.descarga[data-mapa="pnoa"]');
  await expect(fila).toContainText('unos 43 MB');
  await expect(fila.getByRole('button', { name: 'Cancelar' })).toBeHidden();
  await expect(fila.getByRole('button', { name: 'Borrar Satélite (PNOA · IGN)' })).toBeHidden();
  await fila.getByRole('button', { name: 'Descargar Satélite (PNOA · IGN)' }).click();
  await expect(fila.locator('progress')).toBeVisible();
  await expect(fila).toContainText(/Descargado el \d+ \w+\.? \d{4}/, { timeout: 150_000 });
  await expect(fila.getByRole('button', { name: 'Borrar Satélite (PNOA · IGN)' })).toBeVisible();
  const enCache = await page.evaluate(async () => (await (await caches.open('potes-mapa-descargado')).keys()).length);
  expect(enCache).toBe(2932);

  // Sin conexión: la app, las rutas, las capas y el mapa salen de lo guardado.
  await context.unroute(/www\.ign\.es\/wmts\//);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.leaflet-rutas-pane path').first()).toBeAttached();
  await expect(page.getByRole('status').filter({ hasText: 'Sin conexión' }).first()).toBeVisible();
  await expect(page.locator('.pueblo').first()).toBeAttached();
  const teselas = page.locator('.leaflet-tile-pane img.leaflet-tile');
  await expect(teselas.first()).toBeAttached();
  await expect
    .poll(() => teselas.evaluateAll((imgs) => imgs.filter((i) => (i as HTMLImageElement).classList.contains('leaflet-tile-loaded')).length))
    .toBeGreaterThan(4);
  const rotas = await teselas.evaluateAll((imgs) => imgs.filter((i) => !(i as HTMLImageElement).complete || (i as HTMLImageElement).naturalWidth === 0).length);
  expect(rotas).toBe(0);
  await context.setOffline(false);

  // Borrar lo descargado.
  await abrirPanel(page, info);
  await abrirSeccion(page, 'Mapa sin conexión');
  await page.locator('.descarga[data-mapa="pnoa"]').getByRole('button', { name: 'Borrar Satélite (PNOA · IGN)' }).click();
  await expect(page.locator('.descarga[data-mapa="pnoa"]')).toContainText('unos 43 MB');
  expect(await page.evaluate(async () => (await (await caches.open('potes-mapa-descargado')).keys()).length)).toBe(0);
});

test('se puede cancelar la descarga', async ({ page }, info) => {
  await abrirPanel(page, info);
  await abrirSeccion(page, 'Mapa sin conexión');
  const fila = page.locator('.descarga[data-mapa="mtn"]');
  await fila.getByRole('button', { name: 'Descargar Topográfico (MTN · IGN)' }).click();
  await fila.getByRole('button', { name: 'Cancelar' }).click();
  await expect(fila.getByRole('button', { name: 'Descargar Topográfico (MTN · IGN)' })).toBeVisible();
  await expect(fila).toContainText('unos');
});
