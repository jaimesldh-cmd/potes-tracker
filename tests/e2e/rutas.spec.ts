import { expect, test } from '@playwright/test';

const CAPTURAS = 'tests/capturas';

test('dibuja las rutas con halo y las lista con sus datos en español', async ({ page }, info) => {
  const errores: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  page.on('pageerror', (e) => errores.push(e.message));

  await page.goto('./');

  // Dos rutas: cada una con su línea de color y su halo blanco.
  const lineas = page.locator('.leaflet-rutas-pane path');
  await expect(lineas).toHaveCount(4);
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#e8590c"]')).toHaveCount(1);
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#1971c2"]')).toHaveCount(1);
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#ffffff"]')).toHaveCount(2);

  // El encuadre inicial incluye las dos rutas y el hotel.
  const dentro = await page.evaluate(() => {
    const { mapa, rutas } = window.potesTracker!;
    const vista = mapa.getBounds();
    return rutas().every((r) => vista.contains(r.limites));
  });
  expect(dentro).toBe(true);

  if (info.project.name === 'movil') {
    await page.getByRole('button', { name: 'Mostrar u ocultar el panel' }).click();
  }
  const rutas = page.locator('.lista-rutas__ruta');
  await expect(rutas).toHaveCount(2);
  await expect(rutas.nth(0)).toContainText('Fuente Dé → Cosgaya');
  await expect(rutas.nth(0)).toContainText('16,8 km');
  await expect(rutas.nth(0)).toContainText(/\+6\d\d \/ −1\.0\d\d m/);
  await expect(rutas.nth(1)).toContainText('2,9 km');

  await page.waitForTimeout(400);
  await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-rutas.png` });

  // Tocar una ruta la encuadra (y en móvil recoge el panel).
  const zoomAntes = await page.evaluate(() => window.potesTracker!.mapa.getZoom());
  await rutas.nth(1).click();
  await expect.poll(() => page.evaluate(() => window.potesTracker!.mapa.getZoom())).toBeGreaterThan(zoomAntes);
  if (info.project.name === 'movil') {
    await expect(page.locator('#panel')).toHaveAttribute('data-altura', 'recogido');
  }

  expect(errores).toEqual([]);
});

test('si las rutas no cargan, lo dice en el panel', async ({ page }, info) => {
  await page.route(/rutas\.procesadas\.json/, (r) => r.fulfill({ status: 500 }));
  await page.goto('./');
  if (info.project.name === 'movil') {
    await page.getByRole('button', { name: 'Mostrar u ocultar el panel' }).click();
  }
  await expect(page.getByText('No se han podido cargar las rutas.')).toBeVisible();
});
