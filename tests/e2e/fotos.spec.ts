import { expect, test, type Page, type Route, type TestInfo } from './base';

/**
 * Fotos del grupo (CLAUDE.md 6.7) contra un Supabase de mentira: entrar, subir una
 * foto que no dice dónde se hizo (se pone a mano), verla y que el administrador vea
 * su panel. Las reglas de seguridad de verdad están en supabase/esquema.sql.
 */

const SB = 'https://supabase.prueba';
const YO = '11111111-1111-1111-1111-111111111111';
// PNG de 8×8 píxeles (sin EXIF: obliga a ponerla a mano).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGPQqDiBFTEMLQkAAtVaAcSRe60AAAAASUVORK5CYII=',
  'base64',
);

interface FotoGuardada {
  id: string;
  autor: string;
  ruta: string;
  km: number | null;
  lat: number;
  lon: number;
  fecha: string | null;
  como: string;
  archivo: string;
  miniatura: string;
  ancho: number;
  alto: number;
  nota: null;
  creada: string;
  miembros: { nombre: string };
}

async function supabaseDeMentira(page: Page) {
  const fotos: FotoGuardada[] = [];
  const subidos: string[] = [];
  const rpc: { nombre: string; cuerpo: unknown }[] = [];
  const quitadas: string[] = [];
  const sitios: Record<string, unknown>[] = [];
  const estado = { sinRed: false };
  const nombres: Record<string, string> = {};
  const OTRO = '22222222-2222-2222-2222-222222222222';
  const gente = [
    { id: YO, nombre: 'Jaime', admin: true, dentro: true },
    { id: OTRO, nombre: 'Ana', admin: false, dentro: true },
  ];
  const json = (r: Route, cuerpo: unknown, status = 200) =>
    r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });

  await page.addInitScript((sb) => {
    localStorage.setItem('potes-tracker:supabase-pruebas', JSON.stringify({ url: sb, clave: 'clave-de-prueba' }));
  }, SB);

  await page.route(`${SB}/**`, async (r) => {
    if (estado.sinRed) return r.abort('internetdisconnected');
    const req = r.request();
    const url = new URL(req.url());
    const camino = url.pathname;
    if (camino === '/auth/v1/token') {
      const ahora = Math.floor(Date.now() / 1000);
      return json(r, {
        access_token: 'token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: ahora + 3600,
        refresh_token: 'refresco',
        user: { id: YO, aud: 'authenticated', role: 'authenticated', email: 'jaime@prueba.es', app_metadata: {}, user_metadata: {}, created_at: '2026-12-06T00:00:00Z' },
      });
    }
    if (camino === '/rest/v1/miembros') {
      const objeto = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
      const id = url.searchParams.get('id')?.replace('eq.', '');
      const filas = id ? gente.filter((g) => g.id === id) : gente;
      return json(r, objeto ? filas[0] : filas);
    }
    if (camino === '/rest/v1/fotos' && req.method() === 'GET') {
      const ruta = url.searchParams.get('ruta')?.replace('eq.', '');
      return json(r, fotos.filter((f) => f.ruta === ruta));
    }
    if (camino === '/rest/v1/fotos' && req.method() === 'POST') {
      const f = JSON.parse(req.postData() ?? '{}') as Omit<FotoGuardada, 'id' | 'autor' | 'creada' | 'miembros'>;
      fotos.push({ ...f, id: `foto-${fotos.length + 1}`, autor: YO, creada: new Date().toISOString(), nota: null, miembros: { nombre: 'Jaime' } });
      return r.fulfill({ status: 201, body: '' });
    }
    if (camino === '/storage/v1/object/sign/fotos') {
      const { paths } = JSON.parse(req.postData() ?? '{}') as { paths: string[] };
      return json(r, paths.map((p) => ({ path: p, signedURL: `/object/sign/fotos/${p}?token=t`, error: null })));
    }
    if (camino.startsWith('/storage/v1/object/sign/fotos/')) {
      return r.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    }
    if (camino.startsWith('/storage/v1/object/fotos/') && req.method() === 'POST') {
      subidos.push(camino);
      return json(r, { Key: camino, Id: 'x' });
    }
    if (camino === '/rest/v1/rutas_quitadas') {
      if (req.method() === 'GET') return json(r, quitadas.map((ruta) => ({ ruta })));
      if (req.method() === 'POST') {
        quitadas.push((JSON.parse(req.postData() ?? '{}') as { ruta: string }).ruta);
        return r.fulfill({ status: 201, body: '' });
      }
      if (req.method() === 'DELETE') {
        const ruta = url.searchParams.get('ruta')?.replace('eq.', '');
        quitadas.splice(quitadas.indexOf(ruta!), 1);
        return r.fulfill({ status: 204, body: '' });
      }
    }
    if (camino === '/rest/v1/nombres_rutas') {
      if (req.method() === 'GET') return json(r, Object.entries(nombres).map(([ruta, nombre]) => ({ ruta, nombre })));
      const f = JSON.parse(req.postData() ?? '{}') as { ruta: string; nombre: string };
      nombres[f.ruta] = f.nombre;
      return r.fulfill({ status: 201, body: '' });
    }
    if (camino === '/rest/v1/sitios') {
      if (req.method() === 'GET') return json(r, sitios);
      if (req.method() === 'POST') {
        const fila = JSON.parse(req.postData() ?? '{}') as Record<string, unknown>;
        if (sitios.some((x) => x.id === fila.id)) return json(r, { code: '23505', message: 'duplicate' }, 409);
        sitios.push({ ...fila, autor: YO });
        return r.fulfill({ status: 201, body: '' });
      }
      if (req.method() === 'DELETE') {
        const id = url.searchParams.get('id')?.replace('eq.', '');
        sitios.splice(sitios.findIndex((x) => x.id === id), 1);
        return r.fulfill({ status: 204, body: '' });
      }
    }
    if (camino === '/rest/v1/rpc/cambiar_codigo' || camino === '/rest/v1/rpc/quitar_miembro') {
      rpc.push({ nombre: camino.split('/').pop()!, cuerpo: JSON.parse(req.postData() ?? '{}') });
      for (const g of gente) if (!g.admin && (camino.endsWith('cambiar_codigo') || g.id === OTRO)) g.dentro = false;
      return json(r, true);
    }
    if (camino.startsWith('/rest/v1/rpc/espacio_fotos')) return json(r, [{ fotos: fotos.length, bytes: 1234567 }]);
    return json(r, []);
  });
  return { fotos, subidos, rpc, quitadas, sitios, estado, nombres };
}

async function abrirFicha(page: Page, info: TestInfo) {
  if (info.project.name === 'movil') await page.locator('.carrusel__boton').first().click();
  else await page.locator('.lista-rutas__fila', { hasText: 'Fuente Dé →' }).locator('.lista-rutas__ruta').click();
  await expect(page.locator('.ficha').getByRole('heading', { level: 2 })).toHaveText('Fuente Dé → Cosgaya');
}

test('sin cuenta, la ficha invita a entrar; con cuenta se sube una foto puesta a mano y se ve', async ({ page }, info) => {
  const sb = await supabaseDeMentira(page);
  await page.goto('./');
  await abrirFicha(page, info);
  const bloque = page.locator('[data-bloque="fotos"]');
  await expect(bloque).toContainText('Las fotos del grupo son privadas');

  // «Entrar» lleva a «Mi cuenta y fotos».
  await bloque.getByRole('button', { name: 'Entrar' }).click();
  const cuenta = page.locator('[data-seccion="cuenta"]');
  await expect(cuenta.getByLabel('Correo')).toBeVisible();
  await cuenta.getByLabel('Correo').fill('jaime@prueba.es');
  await cuenta.getByLabel('Contraseña').fill('secreto123');
  await cuenta.locator('form').getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(cuenta).toContainText('Hola, Jaime');

  // Administrador: su panel con el espacio usado.
  await cuenta.getByText('Administrar el grupo').click();
  await expect(cuenta.locator('.admin__espacio')).toContainText('0 fotos · 1,2 MB de 1 GB gratis');
  await cuenta.locator('.admin__codigo').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `tests/capturas/${info.project.name}-admin.png` });

  // Vuelve a la ficha y sube una foto sin GPS ni hora: se pone a mano en el perfil.
  if (info.project.name === 'movil') {
    await page.getByRole('button', { name: 'Volver al mapa' }).click();
  }
  await abrirFicha(page, info);
  await expect(bloque).toContainText('Aún no hay fotos de esta ruta');
  await bloque.locator('input[type="file"]').setInputFiles({ name: 'cumbre.png', mimeType: 'image/png', buffer: PNG });
  const dialogo = page.getByRole('dialog', { name: '¿Dónde se hizo esta foto?' });
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByRole('button', { name: 'Ponerla aquí' })).toBeDisabled();
  const zona = (await dialogo.locator('.perfil__zona').boundingBox())!;
  await page.mouse.click(zona.x + zona.width * 0.5, zona.y + zona.height / 2);
  await expect(dialogo.locator('.fotos-dialogo__km')).toContainText('km');
  await dialogo.getByRole('button', { name: 'Ponerla aquí' }).click();
  await expect(dialogo).toBeHidden();

  // Se suben las dos copias (grande y miniatura) a la carpeta de quien sube.
  await expect.poll(() => sb.subidos.length).toBe(2);
  expect(sb.subidos.every((c) => c.includes(`/fotos/${YO}/`))).toBe(true);
  await expect.poll(() => sb.fotos.length).toBe(1);
  expect(sb.fotos[0].como).toBe('mano');
  expect(sb.fotos[0].km).toBeGreaterThan(5);
  await expect(bloque).toContainText('Foto subida');
  await expect(bloque.locator('.fotos__mini')).toHaveCount(1);
  await expect(page.locator('.perfil__marca')).toHaveCount(5); // 4 fuentes + la foto
  await bloque.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `tests/capturas/${info.project.name}-fotos-ficha.png` });

  // Verla en grande.
  await bloque.locator('.fotos__mini').click();
  const visor = page.getByRole('dialog', { name: 'Foto' });
  await expect(visor).toContainText('Jaime');
  await expect(visor).toContainText(/km \d+,\d/);
  await expect(visor.getByRole('button', { name: 'Borrar' })).toBeVisible();
  await page.screenshot({ path: `tests/capturas/${info.project.name}-foto.png` });
  await visor.getByRole('button', { name: 'Cerrar la foto' }).click();
  await expect(visor).toBeHidden();
});

test('sin Supabase configurado, no sale nada de fotos', async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.setItem('potes-tracker:supabase-pruebas', JSON.stringify({ url: '', clave: '' }));
  });
  await page.goto('./');
  await abrirFicha(page, info);
  await expect(page.locator('[data-bloque="fotos"]')).toBeHidden();
});

test('el administrador cambia el código y todos menos él se quedan fuera', async ({ page }, info) => {
  const sb = await supabaseDeMentira(page);
  await page.goto('./');
  await abrirFicha(page, info);
  await page.locator('[data-bloque="fotos"]').getByRole('button', { name: 'Entrar' }).click();
  const cuenta = page.locator('[data-seccion="cuenta"]');
  await cuenta.getByLabel('Correo').fill('jaime@prueba.es');
  await cuenta.getByLabel('Contraseña').fill('secreto123');
  await cuenta.locator('form').getByRole('button', { name: 'Entrar', exact: true }).click();
  await cuenta.getByText('Administrar el grupo').click();
  const ana = cuenta.locator('.admin__miembro', { hasText: 'Ana' });
  await expect(ana.getByRole('button', { name: 'Quitar del grupo' })).toBeVisible();

  page.once('dialog', (d) => d.accept());
  await cuenta.getByLabel('Código nuevo').fill('nuevo2027');
  await cuenta.getByRole('button', { name: 'Cambiar el código' }).click();
  await expect(cuenta).toContainText('Código cambiado');
  expect(sb.rpc).toEqual([{ nombre: 'cambiar_codigo', cuerpo: { nuevo: 'nuevo2027' } }]);
  // Ana se queda fuera (sus fotos siguen) y ya no hace falta «Quitar».
  await expect(ana).toContainText('fuera: falta el código nuevo');
  await expect(ana.getByRole('button', { name: 'Quitar del grupo' })).toHaveCount(0);
});

async function entrarComoAdmin(page: Page, info: TestInfo) {
  await abrirFicha(page, info);
  await page.locator('[data-bloque="fotos"]').getByRole('button', { name: 'Entrar' }).click();
  const cuenta = page.locator('[data-seccion="cuenta"]');
  await cuenta.getByLabel('Correo').fill('jaime@prueba.es');
  await cuenta.getByLabel('Contraseña').fill('secreto123');
  await cuenta.locator('form').getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(cuenta).toContainText('Hola, Jaime');
}

/** Arrastra una fila de la lista de rutas hacia la izquierda. */
async function arrastrarIzquierda(page: Page, nombre: string) {
  const fila = page.locator('.lista-rutas__fila', { hasText: nombre });
  await fila.scrollIntoViewIfNeeded();
  const caja = (await fila.boundingBox())!;
  const y = caja.y + caja.height / 2;
  await page.mouse.move(caja.x + caja.width - 30, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(caja.x + caja.width - 30 - i * 20, y);
  await page.mouse.up();
  return fila;
}

test('el administrador arrastra una ruta para quitarla y la recupera', async ({ page }, info) => {
  const sb = await supabaseDeMentira(page);
  await page.goto('./');
  // Sin cuenta, arrastrar no hace nada.
  if (info.project.name === 'movil') await page.getByRole('button', { name: 'Abrir el menú' }).click();
  let fila = await arrastrarIzquierda(page, 'Congarna → Potes');
  await expect(fila).not.toHaveClass(/lista-rutas__fila--abierta/);
  // Con el ratón, soltar tras arrastrar cuenta como clic y abre la ficha: se cierra.
  await page.keyboard.press('Escape');
  if (info.project.name === 'movil' && (await page.getByRole('button', { name: 'Volver al mapa' }).isVisible())) {
    await page.getByRole('button', { name: 'Volver al mapa' }).click();
  }

  await entrarComoAdmin(page, info);
  if (await page.getByRole('button', { name: 'Cerrar la ficha' }).isVisible()) await page.getByRole('button', { name: 'Cerrar la ficha' }).click();
  await expect(page.locator('.lista-rutas__fila')).toHaveCount(2);
  // Cambiar el nombre.
  fila = await arrastrarIzquierda(page, 'Congarna → Potes');
  await expect(fila).toHaveClass(/lista-rutas__fila--abierta/);
  page.once('dialog', (d) => d.accept('Congarna a Potes por el río'));
  await fila.getByRole('button', { name: 'Cambiar el nombre de Congarna → Potes' }).click();
  await expect(page.locator('.lista-rutas__fila', { hasText: 'Congarna a Potes por el río' })).toHaveCount(1);
  expect(sb.nombres).toEqual({ 'hacia-potes': 'Congarna a Potes por el río' });
  await page.reload();
  await expect(page.locator('.lista-rutas__fila', { hasText: 'Congarna a Potes por el río' })).toHaveCount(1);
  if (info.project.name === 'movil') {
    await expect(page.locator('.carrusel__nombre', { hasText: 'Congarna a Potes por el río' })).toHaveCount(1);
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }

  fila = await arrastrarIzquierda(page, 'Congarna a Potes por el río');
  await expect(fila).toHaveClass(/lista-rutas__fila--abierta/);
  await page.screenshot({ path: `tests/capturas/${info.project.name}-quitar-ruta.png` });
  page.once('dialog', (d) => d.accept());
  await fila.getByRole('button', { name: 'Quitar Congarna a Potes por el río' }).click();
  await expect(page.locator('.lista-rutas__fila')).toHaveCount(1);
  await expect(page.locator('.lista-rutas__contador')).toHaveText('1 de 1 visibles');
  await expect(page.locator('.leaflet-rutas-pane path[stroke="#1971c2"]')).toHaveCount(0);
  expect(sb.quitadas).toEqual(['hacia-potes']);

  // Sigue quitada al volver a abrir la app (también para quien no tiene cuenta).
  await page.reload();
  await expect(page.locator('.lista-rutas__fila')).toHaveCount(1);

  // Se recupera en «Administrar el grupo».
  if (info.project.name === 'movil') await page.getByRole('button', { name: 'Abrir el menú' }).click();
  const cuenta = page.locator('[data-seccion="cuenta"]');
  if (!(await cuenta.isVisible())) await page.locator('summary', { hasText: 'Mi cuenta y fotos' }).click();
  await cuenta.getByText('Administrar el grupo').click();
  const quitada = cuenta.locator('.admin__quitadas li', { hasText: 'Congarna a Potes por el río' });
  await quitada.getByRole('button', { name: 'Recuperar' }).click();
  await expect(page.locator('.lista-rutas__fila')).toHaveCount(2);
  expect(sb.quitadas).toEqual([]);
});

/** Abre un apartado del menú (en el móvil, abre antes el menú). */
async function abrirApartado(page: Page, info: TestInfo, titulo: string) {
  if (info.project.name === 'movil' && !(await page.locator('#panel').evaluate((e) => e.classList.contains('panel--abierto')))) {
    await page.getByRole('button', { name: 'Abrir el menú' }).click();
  }
  const d = page.locator('details', { has: page.locator('summary', { hasText: titulo }) });
  if (!(await d.evaluate((e) => (e as HTMLDetailsElement).open))) await d.locator('summary').click();
  return d;
}

/** Un punto del trazado de una ruta, en píxeles del mapa. */
async function puntoDeRuta(page: Page, id: string) {
  return page.evaluate((id) => {
    const pt = window.potesTracker!;
    const p = pt.estado.ruta(id)!.tramos[0][8];
    pt.mapa.setView([p[0], p[1]], 16, { animate: false });
    const c = pt.mapa.latLngToContainerPoint([p[0], p[1]]);
    const caja = pt.mapa.getContainer().getBoundingClientRect();
    return { x: caja.left + c.x + 25, y: caja.top + c.y + 25 };
  }, id);
}

test('el grupo añade, renombra y quita cosas del mapa a mano, también sin cobertura', async ({ page, context }, info) => {
  const sb = await supabaseDeMentira(page);
  await page.goto('./');

  // Sin cuenta: pide entrar.
  let ver = await abrirApartado(page, info, 'Qué ver en el mapa');
  await ver.getByRole('button', { name: '＋ Añadir algo al mapa' }).click();
  await expect(page.locator('#avisos')).toContainText('entra en tu cuenta del grupo');
  await expect(page.locator('[data-seccion="cuenta"]').getByLabel('Correo')).toBeVisible();
  if (info.project.name === 'movil') await page.getByRole('button', { name: 'Volver al mapa' }).click();

  await entrarComoAdmin(page, info);
  if (await page.getByRole('button', { name: 'Cerrar la ficha' }).isVisible()) {
    await page.getByRole('button', { name: 'Cerrar la ficha' }).click();
  }
  const fuentesAntes = await page.evaluate(() => window.potesTracker!.estado.ruta('hacia-potes')!.enRuta.filter((s) => s.capa === 'agua').length);

  // Añadir una fuente junto a Congarna → Potes, tocando el mapa.
  ver = await abrirApartado(page, info, 'Qué ver en el mapa');
  await ver.getByRole('button', { name: '＋ Añadir algo al mapa' }).click();
  await expect(page.getByText('Toca el mapa donde está')).toBeVisible();
  const p = await puntoDeRuta(page, 'hacia-potes');
  await page.mouse.click(p.x, p.y);
  const dialogo = page.getByRole('dialog', { name: 'Añadir al mapa' });
  await dialogo.getByText('Fuentes y agua').click();
  await dialogo.getByLabel('Nombre (si lo tiene)').fill('Fuente de la Prueba');
  await page.screenshot({ path: `tests/capturas/${info.project.name}-anadir-sitio.png` });
  await dialogo.getByRole('button', { name: 'Añadir' }).click();
  await expect(page.locator('#avisos')).toContainText('Ya lo ve todo el grupo');
  expect(sb.sitios).toHaveLength(1);
  expect(sb.sitios[0]).toMatchObject({ capa: 'agua', accion: 'anadido', nombre: 'Fuente de la Prueba', autor_nombre: 'Jaime' });
  const marcador = page.locator('.leaflet-marker-icon[title="Fuente de la Prueba"]');
  await expect(marcador).toBeAttached();
  // Cuenta como fuente de la ruta.
  await expect
    .poll(() => page.evaluate(() => window.potesTracker!.estado.ruta('hacia-potes')!.enRuta.filter((s) => s.capa === 'agua').length))
    .toBe(fuentesAntes + 1);

  // Cambiarle el nombre desde su popup.
  await marcador.click({ force: true });
  const popup = page.locator('.leaflet-popup');
  await expect(popup).toContainText('Añadido a mano por Jaime');
  await page.screenshot({ path: `tests/capturas/${info.project.name}-popup-sitio.png` });
  page.once('dialog', (d) => d.accept('Fuente Renombrada'));
  await popup.getByRole('button', { name: 'Cambiar nombre' }).click();
  await expect(page.locator('.leaflet-marker-icon[title="Fuente Renombrada"]')).toBeAttached();
  expect(sb.sitios[1]).toMatchObject({ accion: 'renombrado', nombre: 'Fuente Renombrada' });

  // Sin cobertura: «ya no está» se guarda en el móvil y se sube al volver la señal.
  await context.setOffline(true);
  sb.estado.sinRed = true;
  await page.locator('.leaflet-marker-icon[title="Fuente Renombrada"]').click({ force: true });
  page.once('dialog', (d) => d.accept());
  await page.locator('.leaflet-popup').getByRole('button', { name: 'Ya no está' }).click();
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('potes-tracker:sitios-pendientes') ?? '[]').length))
    .toBe(1);
  await expect(page.locator('.leaflet-marker-icon[title="Fuente Renombrada"]')).toHaveCount(0);
  expect(sb.sitios).toHaveLength(2);
  sb.estado.sinRed = false;
  await context.setOffline(false);
  await expect.poll(() => sb.sitios.length).toBe(3);
  expect(sb.sitios[2]).toMatchObject({ accion: 'quitado' });

  // Sigue así al volver a abrir la app.
  await page.reload();
  await expect(page.locator('.leaflet-marker-icon[title="Fuente Renombrada"]')).toHaveCount(0);

  // El administrador lo deshace: la fuente vuelve.
  const cuenta = page.locator('[data-seccion="cuenta"]');
  await abrirApartado(page, info, 'Mi cuenta y fotos');
  await cuenta.getByText('Administrar el grupo').click();
  const cambios = cuenta.locator('.admin__cambios li');
  await expect(cambios).toHaveCount(3);
  await expect(cambios.first()).toContainText('Fuentes y agua · Quitado');
  await cambios.first().getByRole('button', { name: 'Deshacer' }).click();
  await expect(cambios).toHaveCount(2);
  await expect(page.locator('.leaflet-marker-icon[title="Fuente Renombrada"]')).toBeAttached();
});
