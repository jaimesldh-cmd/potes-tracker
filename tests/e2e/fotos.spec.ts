import { expect, test, type Page, type Route, type TestInfo } from '@playwright/test';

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
  const json = (r: Route, cuerpo: unknown, status = 200) =>
    r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });

  await page.addInitScript((sb) => {
    localStorage.setItem('potes-tracker:supabase-pruebas', JSON.stringify({ url: sb, clave: 'clave-de-prueba' }));
  }, SB);

  await page.route(`${SB}/**`, async (r) => {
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
      const fila = { nombre: 'Jaime', admin: true };
      const objeto = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object');
      return json(r, objeto ? fila : [fila]);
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
    if (camino.startsWith('/rest/v1/rpc/espacio_fotos')) return json(r, [{ fotos: fotos.length, bytes: 1234567 }]);
    return json(r, []);
  });
  return { fotos, subidos };
}

async function abrirFicha(page: Page, info: TestInfo) {
  if (info.project.name === 'movil') await page.locator('.carrusel__boton').first().click();
  else await page.locator('.lista-rutas__fila', { hasText: 'Fuente Dé →' }).getByRole('button').click();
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
  await expect(cuenta.locator('.admin__espacio')).toContainText('0 fotos');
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
