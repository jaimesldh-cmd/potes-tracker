import { expect, test, type Page, type TestInfo } from './base';

const CAPTURAS = 'tests/capturas';
const NARANJA = '.leaflet-rutas-pane path[stroke="#e8590c"]';
const AZUL = '.leaflet-rutas-pane path[stroke="#1971c2"]';

/** En móvil hay que desplegar la hoja inferior para ver la lista. */
async function abrirPanel(page: Page, info: TestInfo) {
  if (info.project.name === 'movil' && !(await page.locator('#panel').evaluate((e) => e.classList.contains('panel--abierto')))) {
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }
}

const fila = (page: Page, nombre: string) => page.locator('.lista-rutas__fila', { hasText: nombre });

/** Posición en pantalla de un punto de una ruta: 'inicio', 'final' o 'medio' del trazado. */
async function pixel(page: Page, id: string, donde: 'inicio' | 'final' | 'medio') {
  return page.evaluate(
    ([id, donde]) => {
      const { mapa, estado } = window.potesTracker!;
      const r = estado.ruta(id)!;
      const tramo = r.tramos[0];
      const pos = donde === 'medio' ? tramo[Math.floor(tramo.length / 2)].slice(0, 2) : r[donde as 'inicio' | 'final'];
      const p = mapa.latLngToContainerPoint(pos as [number, number]);
      const caja = document.getElementById('mapa')!.getBoundingClientRect();
      return { x: caja.left + p.x, y: caja.top + p.y };
    },
    [id, donde] as const,
  );
}

const errores = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const lista: string[] = [];
  errores.set(page, lista);
  page.on('console', (m) => m.type() === 'error' && lista.push(m.text()));
  page.on('pageerror', (e) => lista.push(e.message));
  await page.goto('./');
  await expect(page.locator(NARANJA)).toHaveCount(1);
});

// Ningún error en la consola, salvo en las pruebas que los provocan a propósito.
test.afterEach(async ({ page }, info) => {
  if (!info.annotations.some((a) => a.type === 'provoca-errores')) expect(errores.get(page)).toEqual([]);
});

test('dibuja las rutas con halo y bolitas de inicio y final', async ({ page }) => {
  await expect(page.locator(AZUL)).toHaveCount(1);
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#ffffff"]')).toHaveCount(2);
  // Verde (inicio, mayor) y roja (final) por ruta.
  await expect(page.locator('.leaflet-bolitas-pane path[fill="#2f9e44"]')).toHaveCount(2);
  await expect(page.locator('.leaflet-bolitas-pane path[fill="#e03131"]')).toHaveCount(2);

  // El encuadre inicial incluye las dos rutas.
  const dentro = await page.evaluate(() => {
    const { mapa, estado, capaRutas } = window.potesTracker!;
    return estado.rutas.every((r) => mapa.getBounds().contains(capaRutas.limites(r.id)!));
  });
  expect(dentro).toBe(true);
});

test('al pasar por las bolitas dice «Inicio» o «Final» y el nombre', async ({ page }, info) => {
  test.skip(info.project.name === 'movil', 'En móvil no hay cursor');
  const inicio = await pixel(page, 'fuente-de-cosgaya', 'inicio');
  await page.mouse.move(inicio.x, inicio.y);
  await expect(page.getByRole('tooltip', { name: 'Inicio · Fuente Dé → Cosgaya' })).toBeVisible();
  const final = await pixel(page, 'hacia-potes', 'final');
  await page.mouse.move(final.x, final.y);
  await expect(page.getByRole('tooltip', { name: 'Final · Congarna → Potes' })).toBeVisible();
});

test('casillas, «Todas», «Ninguna» y contador; se recuerda al volver', async ({ page }, info) => {
  await abrirPanel(page, info);
  const contador = page.locator('.lista-rutas__contador');
  await expect(contador).toHaveText('2 de 2 visibles');
  await expect(page.getByRole('button', { name: 'Todas' })).toBeDisabled();

  await fila(page, 'Potes').getByRole('checkbox').uncheck();
  await expect(contador).toHaveText('1 de 2 visibles');
  await expect(page.locator(AZUL)).toHaveCount(0);
  await expect(page.locator('.leaflet-bolitas-pane path')).toHaveCount(2);

  await page.getByRole('button', { name: 'Ninguna' }).click();
  await expect(contador).toHaveText('0 de 2 visibles');
  await expect(page.locator('.leaflet-rutas-pane path')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ninguna' })).toBeDisabled();

  await page.getByRole('button', { name: 'Todas' }).click();
  await expect(contador).toHaveText('2 de 2 visibles');
  await fila(page, 'Fuente Dé').getByRole('checkbox').uncheck();

  await page.reload();
  await abrirPanel(page, info);
  await expect(page.locator('.lista-rutas__contador')).toHaveText('1 de 2 visibles');
  await expect(page.locator(NARANJA)).toHaveCount(0);
});

test('ficha: datos, perfil con punto en el mapa, «Ir al inicio» y ×; sin «Solo esta»', async ({ page }, info) => {
  await abrirPanel(page, info);
  await fila(page, 'Fuente Dé').locator('.lista-rutas__ruta').click();

  const ficha = page.locator('.ficha');
  await expect(ficha).toBeVisible();
  await expect(ficha.getByRole('heading', { level: 2 })).toHaveText('Fuente Dé → Cosgaya');
  await expect(ficha.locator('.ficha__lugares')).toHaveText('Sale de Fuente Dé · llega al Hotel del Oso');
  await expect(ficha).toContainText('7,3 km en línea recta');
  for (const texto of ['9 nov 2023', '16,8 km', '6 h 43 min', '4 h 22 min', '+614 / −1.018 m', '665 – 1.438 m']) {
    await expect(ficha).toContainText(texto);
  }
  await expect(page.locator('.lista-rutas')).toBeHidden();

  // La seleccionada, más gruesa; la otra, atenuada.
  await expect(page.locator(NARANJA)).toHaveAttribute('stroke-width', '6');
  await expect(page.locator(AZUL)).toHaveAttribute('stroke-opacity', '0.45');

  // Perfil: al recorrerlo sale km y altitud, y un punto en el mapa.
  const perfil = page.locator('.perfil__zona');
  await perfil.scrollIntoViewIfNeeded();
  const caja = (await perfil.boundingBox())!;
  await page.mouse.move(caja.x + caja.width * 0.4, caja.y + caja.height / 2);
  await expect(page.locator('.perfil__cursor-texto')).toHaveText(/^km \d+,\d · \d\.?\d{3} m$/);
  await expect(page.locator('.leaflet-cursor-perfil-pane path')).toHaveCount(1);
  const enRuta = await page.evaluate(() => {
    const { capaRutas } = window.potesTracker!;
    const cursor = (capaRutas as unknown as { cursor: { getLatLng(): { lat: number; lng: number } } }).cursor.getLatLng();
    return capaRutas.limites('fuente-de-cosgaya')!.contains(cursor);
  });
  expect(enRuta).toBe(true);
  await page.screenshot({ path: `${CAPTURAS}/${info.project.name}-ficha.png` });

  // «Ir al inicio»: las cuatro opciones apuntan al primer punto.
  await ficha.locator('.ir-a[data-destino="inicio"] summary').click();
  const enlaces = ficha.locator('.ir-a[data-destino="inicio"] .ir-a__opcion');
  await expect(enlaces).toHaveText(['Google Maps', 'Waze', 'Apple Maps', 'Otra app (Android)']);
  const inicio = await page.evaluate(() => window.potesTracker!.estado.ruta('fuente-de-cosgaya')!.inicio.join(','));
  for (const href of await enlaces.evaluateAll((as) => as.map((a) => a.getAttribute('href')!))) {
    expect(href).toContain(inicio);
  }
  await expect(enlaces.first()).toHaveAttribute('href', `https://www.google.com/maps/dir/?api=1&destination=${inicio}`);
  await expect(enlaces.last()).toHaveAttribute('href', new RegExp(`^geo:${inicio}`));

  // «Ir al final»: abre su menú, cierra el otro y apunta al último punto.
  await ficha.locator('.ir-a[data-destino="final"] summary').click();
  await expect(ficha.locator('.ir-a[data-destino="inicio"]')).not.toHaveAttribute('open');
  const final = await page.evaluate(() => window.potesTracker!.estado.ruta('fuente-de-cosgaya')!.final.join(','));
  await expect(ficha.locator('.ir-a[data-destino="final"] .ir-a__opcion').first()).toHaveAttribute(
    'href',
    `https://www.google.com/maps/dir/?api=1&destination=${final}`,
  );

  // «Solo esta» se quitó (6 dic 2026): ya se hace con las casillas.
  await expect(page.getByRole('button', { name: 'Solo esta' })).toHaveCount(0);

  // × cierra la ficha y deselecciona.
  await page.getByRole('button', { name: 'Cerrar la ficha' }).click();
  await expect(ficha).toBeHidden();
  await expect(page.locator('.lista-rutas__contador')).toHaveText('2 de 2 visibles');
  await expect(page.locator(NARANJA)).toHaveAttribute('stroke-width', '4');
  await expect(page.locator('.leaflet-cursor-perfil-pane path')).toHaveCount(0);
});

test('tocar una ruta en el mapa: en PC abre su ficha; en el móvil saca su tarjeta abajo', async ({ page }, info) => {
  if (info.project.name === 'movil') {
    // Aunque las tarjetas estén ocultas, tocar la ruta las saca con la suya en el centro.
    await page.getByRole('button', { name: 'Ocultar las tarjetas de rutas' }).click();
  }
  const linea = await pixel(page, 'hacia-potes', 'medio');
  await page.mouse.click(linea.x, linea.y);
  if (info.project.name === 'movil') {
    await expect(page.locator('.carrusel__tarjeta--activa')).toHaveAttribute('data-ruta', 'hacia-potes');
    await expect(page.locator('.carrusel__tarjeta--activa')).toBeVisible();
    await expect(page.locator(AZUL)).toHaveAttribute('stroke-width', '6');
    await expect(page.locator('.ficha')).toBeHidden();
    // Tocar la tarjeta abre la ficha.
    await page.locator('.carrusel__tarjeta--activa .carrusel__boton').click();
  }
  await expect(page.locator('.ficha').getByRole('heading', { level: 2 })).toHaveText('Congarna → Potes');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ficha')).toBeHidden();
  if (info.project.name === 'movil') await expect(page.locator('#panel')).not.toHaveClass(/panel--abierto/);
});

test('si las rutas no cargan, lo dice en el panel', async ({ page }, info) => {
  info.annotations.push({ type: 'provoca-errores' });
  await page.route(/rutas\.procesadas\.json/, (r) => r.fulfill({ status: 500 }));
  await page.reload();
  await abrirPanel(page, info);
  await expect(page.getByText('No se han podido cargar las rutas.')).toBeVisible();
});

test('móvil: tarjetas de rutas sobre el mapa; al pasarlas se destaca la ruta y al tocarlas se abre la ficha', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Solo en móvil');
  const tarjetas = page.locator('.carrusel__tarjeta[data-ruta]');
  await expect(tarjetas).toHaveCount(2);
  await expect(tarjetas.first()).toContainText('Fuente Dé → Cosgaya');
  await expect(tarjetas.first()).toContainText('16,8 km');
  await expect(tarjetas.first()).toContainText('4 fuentes');

  // Pasar a la segunda: se destaca su ruta y el mapa la encuadra.
  await page.locator('.carrusel__pista').evaluate((p) => p.scrollBy({ left: p.clientWidth }));
  await expect(page.locator('.carrusel__tarjeta--activa')).toHaveAttribute('data-ruta', 'hacia-potes');
  await expect(page.locator(AZUL)).toHaveAttribute('stroke-width', '6');
  const encuadrada = await page.evaluate(() => {
    const { mapa, capaRutas } = window.potesTracker!;
    return mapa.getBounds().contains(capaRutas.limites('hacia-potes')!) && mapa.getZoom() >= 13;
  });
  expect(encuadrada).toBe(true);
  await page.screenshot({ path: `${CAPTURAS}/movil-carrusel.png` });

  // Tocarla abre la ficha a pantalla completa; «atrás» del móvil vuelve al mapa.
  await tarjetas.nth(1).click();
  await expect(page.locator('.ficha').getByRole('heading', { level: 2 })).toHaveText('Congarna → Potes');
  await expect(page.locator('#panel')).toHaveClass(/panel--abierto/);
  await page.goBack();
  await expect(page.locator('#panel')).not.toHaveClass(/panel--abierto/);
  await expect(page.locator('.ficha')).toBeHidden();
  await expect(page).toHaveURL(/potes-tracker\/$/);
});

test('móvil: el perfil sobre el mapa mueve el punto por la ruta; «atrás» vuelve a la ficha', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Solo en móvil');
  await page.locator('.carrusel__boton').first().click();
  await page.getByRole('button', { name: 'Ver el perfil sobre el mapa' }).click();
  const barra = page.getByRole('region', { name: 'Perfil de altitud sobre el mapa' });
  await expect(barra).toBeVisible();
  await expect(barra).toContainText('Fuente Dé → Cosgaya');
  await expect(page.locator('#panel')).not.toHaveClass(/panel--abierto/);
  await expect(page.locator('.carrusel')).toBeHidden();

  // Pasar el dedo por la gráfica: sale el punto en el mapa, a la vista.
  const zona = (await barra.locator('.perfil__zona').boundingBox())!;
  await page.mouse.move(zona.x + zona.width * 0.5, zona.y + zona.height / 2);
  await page.mouse.down();
  await page.mouse.move(zona.x + zona.width * 0.6, zona.y + zona.height / 2);
  await expect(barra.locator('.perfil__cursor-texto')).toContainText('km');
  await expect(page.locator('.leaflet-cursor-perfil-pane path')).toHaveCount(1);
  const punto = (await page.locator('.leaflet-cursor-perfil-pane path').boundingBox())!;
  const caja = (await barra.boundingBox())!;
  expect(punto.y + punto.height).toBeLessThan(caja.y);
  await page.mouse.up();
  await page.screenshot({ path: `${CAPTURAS}/movil-perfil-mapa.png` });

  // «Atrás» (o la ×) vuelve a la ficha.
  await page.goBack();
  await expect(barra).toBeHidden();
  await expect(page.locator('.ficha').getByRole('heading', { level: 2 })).toHaveText('Fuente Dé → Cosgaya');
  await expect(page.locator('#panel')).toHaveClass(/panel--abierto/);
  await page.getByRole('button', { name: 'Ver el perfil sobre el mapa' }).click();
  await barra.getByRole('button', { name: 'Volver a la ficha' }).click();
  await expect(barra).toBeHidden();
  await expect(page.locator('#panel')).toHaveClass(/panel--abierto/);
});

test('móvil: el aviso «No hay rutas a la vista» se quita con la × y no vuelve', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Las tarjetas solo salen en el móvil');
  await abrirPanel(page, info);
  await page.getByRole('button', { name: 'Ninguna' }).click();
  await page.getByRole('button', { name: 'Volver al mapa' }).click();
  const aviso = page.locator('.carrusel__tarjeta--vacia');
  await expect(aviso).toContainText('No hay rutas a la vista');
  await aviso.getByRole('button', { name: 'Quitar este aviso' }).click();
  await expect(aviso).toBeHidden();
  await page.reload();
  await expect(page.locator('.lista-rutas__contador')).toHaveText('0 de 2 visibles');
  await expect(aviso).toBeHidden();
  // Con rutas a la vista, las tarjetas vuelven.
  await abrirPanel(page, info);
  await page.getByRole('button', { name: 'Todas' }).click();
  await page.getByRole('button', { name: 'Volver al mapa' }).click();
  await expect(page.locator('.carrusel__boton')).toHaveCount(2);
});

test('móvil: las tarjetas se ocultan y quedan todas las rutas sin destacar ninguna', async ({ page }, info) => {
  test.skip(info.project.name !== 'movil', 'Las tarjetas solo salen en el móvil');
  // Con una tarjeta pasada, su ruta está destacada.
  await page.locator('.carrusel__pista').evaluate((p) => p.scrollBy({ left: p.clientWidth }));
  await expect(page.locator(AZUL)).toHaveAttribute('stroke-width', '6');

  await page.getByRole('button', { name: 'Ocultar las tarjetas de rutas' }).click();
  await expect(page.locator('.carrusel__boton').first()).toBeHidden();
  await expect(page.locator(AZUL)).toHaveAttribute('stroke-width', '4');
  await expect(page.locator(NARANJA)).toHaveAttribute('stroke-opacity', '1');
  await page.screenshot({ path: `${CAPTURAS}/movil-tarjetas-ocultas.png` });

  // Se recuerda al volver a abrir la app.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ver las tarjetas de rutas' })).toBeVisible();
  await expect(page.locator('.carrusel__boton').first()).toBeHidden();

  // «Rutas» las vuelve a enseñar.
  await page.getByRole('button', { name: 'Ver las tarjetas de rutas' }).click();
  await expect(page.locator('.carrusel__boton')).toHaveCount(2);
  await expect(page.locator('.carrusel__boton').first()).toBeVisible();
});

test('PC: el panel se oculta con « y vuelve con ☰ o al tocar una ruta', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', 'El panel lateral es del PC');
  await page.screenshot({ path: `${CAPTURAS}/pc-panel-visible.png` });
  await page.getByRole('button', { name: 'Ocultar el panel' }).click();
  await expect(page.locator('#panel')).toBeHidden();
  await expect.poll(async () => (await page.locator('#mapa').boundingBox())!.x).toBe(0);
  await expect(page.getByRole('button', { name: 'Abrir el menú' })).toBeVisible();
  await page.screenshot({ path: `${CAPTURAS}/pc-panel-oculto.png` });

  // Se recuerda.
  await page.reload();
  await expect(page.locator('#panel')).toBeHidden();

  // ☰ lo vuelve a sacar.
  await page.getByRole('button', { name: 'Abrir el menú' }).click();
  await expect(page.locator('#panel')).toBeVisible();
  await expect.poll(async () => (await page.locator('#mapa').boundingBox())!.x).toBe(360);

  // Oculto, tocar una ruta saca el panel con su ficha.
  await page.getByRole('button', { name: 'Ocultar el panel' }).click();
  const linea = await pixel(page, 'hacia-potes', 'medio');
  await page.mouse.click(linea.x, linea.y);
  await expect(page.locator('#panel')).toBeVisible();
  await expect(page.locator('.ficha').getByRole('heading', { level: 2 })).toHaveText('Congarna → Potes');
});
