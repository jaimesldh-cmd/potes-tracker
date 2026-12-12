import { expect, test, type Page, type TestInfo } from './base';

/** Fase 5: «Dónde estoy» e «Iniciar ruta», con el GPS simulado. */

async function abrirPanel(page: Page, info: TestInfo) {
  if (info.project.name === 'movil' && !(await page.locator('#panel').evaluate((e) => e.classList.contains('panel--abierto')))) {
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }
}

/** Punto de la ruta a una fracción de su recorrido. */
async function puntoDeRuta(page: Page, fraccion: number) {
  return page.evaluate((f) => {
    const puntos = window.potesTracker!.estado.ruta('fuente-de-cosgaya')!.tramos.flat();
    const p = puntos[Math.floor(puntos.length * f)];
    return { latitude: p[0], longitude: p[1] };
  }, fraccion);
}

const errores = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page, context }) => {
  const lista: string[] = [];
  errores.set(page, lista);
  page.on('console', (m) => m.type() === 'error' && lista.push(m.text()));
  page.on('pageerror', (e) => lista.push(e.message));
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: 43.11517, longitude: -4.72899, accuracy: 10 });
  await page.goto('./');
  await expect(page.locator('.leaflet-rutas-pane path').first()).toBeAttached();
});

test.afterEach(async ({ page }) => {
  expect(errores.get(page)).toEqual([]);
});

test('«Dónde estoy» enseña tu posición y se apaga', async ({ page }, info) => {
  test.skip(info.project.name === 'pc', 'En PC el botón solo sale con una ruta iniciada');
  const boton = page.getByRole('button', { name: 'Dónde estoy' });
  await boton.click();
  await expect(page.locator('.leaflet-posicion-pane .posicion__punto')).toHaveCount(1);
  await expect(page.locator('.control-ubicacion__boton')).toHaveAttribute('aria-pressed', 'true');
  const centro = await page.evaluate(() => window.potesTracker!.mapa.getCenter());
  expect(centro.lat).toBeCloseTo(43.11517, 3);

  await page.getByRole('button', { name: 'Dejar de usar la ubicación' }).click();
  await expect(page.locator('.posicion__punto')).toHaveCount(0);
});

test('«Iniciar ruta»: lo hecho, lo que queda, salirse del camino, seguir tras recargar y terminar', async ({ page, context }, info) => {
  await context.setGeolocation({ ...(await puntoDeRuta(page, 0.35)), accuracy: 10 });
  await abrirPanel(page, info);
  await page.locator('.lista-rutas__fila', { hasText: 'Fuente Dé →' }).locator('.lista-rutas__ruta').click();
  await page.getByRole('button', { name: 'Iniciar ruta' }).click();

  const tarjeta = page.getByRole('region', { name: 'Ruta iniciada' });
  await expect(tarjeta).toBeVisible();
  await expect(tarjeta).toContainText('Fuente Dé → Cosgaya');
  for (const t of ['Hecho', 'Quedan', 'Desnivel que queda', 'Andando', 'Próximo:']) await expect(tarjeta).toContainText(t);
  const hecho = Number((await tarjeta.locator('dd').first().textContent())!.replace(' km', '').replace(',', '.'));
  expect(hecho).toBeGreaterThan(2);
  expect(hecho).toBeLessThan(8);
  // En el móvil se cierra la ficha para ver el mapa.
  if (info.project.name === 'movil') await expect(page.locator('#panel')).not.toHaveClass(/panel--abierto/);
  // Con la ruta iniciada, las demás rutas desaparecen del mapa.
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#1971c2"]')).toHaveCount(0);
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#e8590c"]')).toHaveCount(1);
  await page.screenshot({ path: `tests/capturas/${info.project.name}-ruta-iniciada.png` });

  // «Perfil» (móvil): la gráfica sobre el mapa con «Estás aquí»; se cierra y sigue en el mapa.
  if (info.project.name === 'movil') {
    const boton = tarjeta.getByRole('button', { name: 'Perfil', exact: true });
    await boton.click();
    const barra = page.getByRole('region', { name: 'Perfil de altitud sobre el mapa' });
    await expect(barra).toBeVisible();
    await expect(boton).toHaveAttribute('aria-pressed', 'true');
    await expect(barra.locator('.perfil__yo')).toHaveCount(1);
    await page.screenshot({ path: 'tests/capturas/movil-ruta-iniciada-perfil.png' });
    await boton.click();
    await expect(barra).toBeHidden();
    await expect(page.locator('#panel')).not.toHaveClass(/panel--abierto/);
  } else {
    // En PC, «Estás aquí» en el perfil de la ficha.
    await expect(page.locator('.ficha .perfil__yo')).toHaveCount(1);
  }

  // Te sales del camino: unos 300 m al este.
  const p = await puntoDeRuta(page, 0.35);
  await context.setGeolocation({ latitude: p.latitude, longitude: p.longitude + 0.0037, accuracy: 10 });
  await expect(tarjeta).toContainText(/Te has alejado \d+ m del camino/);
  await expect(tarjeta).toHaveClass(/seguimiento--fuera/);

  // Si el móvil recarga la página, la ruta sigue iniciada.
  await page.reload();
  await expect(page.getByRole('region', { name: 'Ruta iniciada' })).toBeVisible();

  await page.getByRole('region', { name: 'Ruta iniciada' }).getByRole('button', { name: 'Terminar' }).click();
  await expect(page.getByRole('region', { name: 'Ruta iniciada' })).toBeHidden();
  await expect(page.locator('.posicion__punto')).toHaveCount(0);
  // Al terminar vuelven las demás.
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#1971c2"]')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.lista-rutas__fila').first()).toBeAttached();
  await expect(page.getByRole('region', { name: 'Ruta iniciada' })).toBeHidden();
});

test('lejos de la ruta dice a cuánto está el inicio', async ({ page, context }, info) => {
  await context.setGeolocation({ latitude: 43.3, longitude: -4.6, accuracy: 10 });
  await abrirPanel(page, info);
  await page.locator('.lista-rutas__fila', { hasText: 'Fuente Dé →' }).locator('.lista-rutas__ruta').click();
  await page.getByRole('button', { name: 'Iniciar ruta' }).click();
  await expect(page.getByRole('region', { name: 'Ruta iniciada' })).toContainText(/Estás a \d+,\d km del inicio/);
  // Se ve la ruta entera, tu posición y una línea de puntos hasta el inicio.
  await expect(page.locator('path[stroke-dasharray="2 8"]')).toHaveCount(1);
  // (con espera: el mapa puede estar aún moviéndose)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { mapa, capaRutas } = window.potesTracker!;
        return mapa.getBounds().contains(capaRutas.limites('fuente-de-cosgaya')!) && mapa.getBounds().contains([43.3, -4.6]);
      }),
    )
    .toBe(true);
  const tarjeta = page.getByRole('region', { name: 'Ruta iniciada' });
  await expect(tarjeta.getByRole('link', { name: 'Cómo llegar al inicio' })).toHaveAttribute('href', /google\.com\/maps/);

  // «Ver simulación»: el punto avanza por la ruta, lo andado se pinta en gris y la barra crece.
  await tarjeta.getByRole('button', { name: 'Ver simulación' }).click();
  await expect(tarjeta.getByText('Simulación', { exact: true })).toBeVisible();
  await expect(tarjeta).toContainText('Quedan');
  await expect(page.locator('path.ruta__hecho')).toHaveCount(1);
  await expect(page.locator('path[stroke-dasharray="2 8"]')).toHaveCount(0);
  await expect
    .poll(async () => Number((await tarjeta.locator('.seguimiento__barra span').getAttribute('style'))?.match(/(\d+)%/)?.[1] ?? 0))
    .toBeGreaterThan(5);
  // Hecho + quedan = longitud de la ruta (16,8 km).
  const [hecho, quedan] = await tarjeta.locator('dd').evaluateAll((d) => d.slice(0, 2).map((e) => Number(e.textContent!.replace(' km', '').replace(',', '.'))));
  expect(hecho + quedan).toBeCloseTo(16.8, 0);
  // En la ficha el botón pasa a «Terminar ruta».
  // Tocar el nombre en la tarjeta vuelve a abrir la ficha.
  if (info.project.name === 'movil') await page.getByRole('button', { name: 'Ver la ficha de la ruta' }).click();
  await page.getByRole('button', { name: 'Terminar ruta' }).click();
  await expect(page.getByRole('region', { name: 'Ruta iniciada' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Iniciar ruta' })).toBeVisible();
});

test('sin permiso de ubicación lo dice y deja reintentar', async ({ page, context }, info) => {
  await context.clearPermissions();
  await abrirPanel(page, info);
  await page.locator('.lista-rutas__fila', { hasText: 'Fuente Dé →' }).locator('.lista-rutas__ruta').click();
  await page.getByRole('button', { name: 'Iniciar ruta' }).click();
  const tarjeta = page.getByRole('region', { name: 'Ruta iniciada' });
  await expect(tarjeta).toContainText('El GPS está apagado o sin permiso.');
  await context.grantPermissions(['geolocation']);
  await page.getByRole('button', { name: 'Dónde estoy' }).click();
  await expect(tarjeta).toContainText('Hecho');
});
