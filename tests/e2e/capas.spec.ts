import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** Fase 4: pueblos, capas de montaña y «En esta ruta». */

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

async function abrirSelector(page: Page) {
  const abierto = page.locator('.leaflet-control-layers-expanded');
  if ((await abierto.count()) > 0) return;
  await page.locator('.leaflet-control-layers').hover();
  if ((await abierto.count()) === 0) {
    await page.getByRole('button', { name: 'Cambiar de mapa' }).click({ timeout: 5_000 });
  }
  await expect(abierto).toHaveCount(1);
}

const errores = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const lista: string[] = [];
  errores.set(page, lista);
  page.on('console', (m) => m.type() === 'error' && lista.push(m.text()));
  page.on('pageerror', (e) => lista.push(e.message));
  await page.goto('./');
  await expect(page.locator('.pueblo').first()).toBeAttached();
});

test.afterEach(async ({ page }) => {
  expect(errores.get(page)).toEqual([]);
});

test('salen los nombres de los pueblos; las aldeas, al acercarse', async ({ page }) => {
  await page.evaluate(() => window.potesTracker!.mapa.setView([43.15, -4.62], 11, { animate: false }));
  await expect(page.locator('.pueblo--grande', { hasText: /^Potes$/ })).toBeVisible();
  await expect(page.locator('.pueblo--aldea').first()).toBeHidden();
  await page.evaluate(() => window.potesTracker!.mapa.setView([43.11517, -4.72899], 14, { animate: false }));
  await expect(page.locator('.pueblo', { hasText: /^Cosgaya$/ })).toBeVisible();
});

test('las capas se activan y desactivan desde el selector y se recuerdan', async ({ page }) => {
  await abrirSelector(page);
  const miradores = page.locator('.leaflet-control-layers-overlays label', { hasText: 'Miradores' }).getByRole('checkbox');
  await expect(miradores).not.toBeChecked();
  await miradores.check();
  await expect(page.locator('.sitio--miradores').first()).toBeAttached();
  const agua = page.locator('.leaflet-control-layers-overlays label', { hasText: 'Fuentes y agua' }).getByRole('checkbox');
  await agua.uncheck();
  await expect(page.locator('.sitio--agua')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.sitio--miradores').first()).toBeAttached();
  await expect(page.locator('.sitio--agua')).toHaveCount(0);
});

test('la lista dice de dónde sale cada ruta y qué tiene', async ({ page }, info) => {
  await abrirPanel(page, info);
  const fila = page.locator('.lista-rutas__fila', { hasText: 'Fuente Dé →' });
  await expect(fila.locator('.lista-rutas__lugar')).toHaveText('Sale de Fuente Dé');
  await expect(fila.locator('.etiqueta')).toContainText(['4 fuentes']);
});

test('«En esta ruta» lista las fuentes y abre la elegida en el mapa', async ({ page }, info) => {
  await abrirPanel(page, info);
  await page.locator('.lista-rutas__fila', { hasText: 'Fuente Dé →' }).getByRole('button').click();
  const bloque = page.locator('[data-bloque="en-ruta"]');
  await expect(bloque.getByRole('heading', { name: 'En esta ruta' })).toBeVisible();
  const sitios = bloque.locator('.en-ruta__sitio');
  await expect(sitios).toHaveCount(4);
  await expect(sitios.first()).toContainText('km 0,0');
  await expect(page.locator('.perfil__marca')).toHaveCount(4);

  await sitios.filter({ hasText: 'Fuente Covarance' }).click();
  await expect(page.locator('.leaflet-popup')).toContainText('Fuente Covarance');
  await expect(page.locator('.leaflet-popup')).toContainText('la potabilidad no está garantizada');
});

test('«Qué ver en el mapa» activa y desactiva capas y va a la par con el selector', async ({ page }, info) => {
  await abrirPanel(page, info);
  await abrirSeccion(page, 'Qué ver en el mapa');
  const seccion = page.locator('[data-seccion="ver"]');
  const fuentes = seccion.getByRole('switch', { name: 'Fuentes y agua' });
  await expect(fuentes).toBeChecked();
  await fuentes.uncheck();
  await expect(page.locator('.sitio--agua')).toHaveCount(0);
  const cumbres = seccion.getByRole('switch', { name: 'Cumbres' });
  await cumbres.check();
  await expect(page.locator('.sitio--cumbres').first()).toBeAttached();

  // El selector del mapa muestra lo mismo.
  if (info.project.name === 'movil') await page.getByRole('button', { name: 'Volver al mapa' }).click();
  await abrirSelector(page);
  const overlays = page.locator('.leaflet-control-layers-overlays');
  await expect(overlays.locator('label', { hasText: 'Fuentes y agua' }).getByRole('checkbox')).not.toBeChecked();
  await expect(overlays.locator('label', { hasText: 'Cumbres' }).getByRole('checkbox')).toBeChecked();

  await page.reload();
  await abrirPanel(page, info);
  // El apartado se queda abierto como se dejó.
  await expect(page.locator('details[data-plegable="ver"]')).toHaveAttribute('open', '');
  await expect(page.locator('[data-seccion="ver"]').getByRole('switch', { name: 'Fuentes y agua' })).not.toBeChecked();
  await expect(page.locator('[data-seccion="ver"]').getByRole('switch', { name: 'Cumbres' })).toBeChecked();
});
