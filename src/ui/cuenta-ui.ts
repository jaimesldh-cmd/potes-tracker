import type { Cuenta } from '../grupo/cuenta';
import { construirAdmin, type RutasQuitadasAdmin } from './admin-ui';

/**
 * «Mi cuenta» en el menú: entrar, crear la cuenta con el código del grupo, o salir.
 * Hace falta para ver y subir las fotos del grupo.
 */
export function construirCuenta(
  contenedor: HTMLElement,
  cuenta: Cuenta,
  alCambiarFotos: () => void,
  rutasQuitadas: RutasQuitadasAdmin,
): void {
  let modo: 'entrar' | 'crear' = 'entrar';

  const pintar = () => {
    contenedor.replaceChildren();
    switch (cuenta.estado) {
      case 'sin-configurar':
        contenedor.append(parrafo('Las fotos del grupo aún no están listas.'));
        return;
      case 'cargando':
        contenedor.append(parrafo('Cargando…'));
        return;
      case 'dentro': {
        const hola = parrafo('');
        hola.className = 'cuenta__hola';
        hola.append('Hola, ', negrita(cuenta.nombre ?? ''), '. Ya puedes ver y subir fotos en cada ruta.');
        const salir = boton('Salir de la cuenta', () => void cuenta.salir());
        contenedor.append(hola);
        if (cuenta.admin) contenedor.append(construirAdmin(alCambiarFotos, rutasQuitadas));
        contenedor.append(salir);
        return;
      }
      case 'sin-codigo':
        contenedor.append(
          parrafo(
            cuenta.codigoCambiado
              ? 'El código del grupo ha cambiado. Pide el nuevo a quien lleva la app y ponlo aquí.'
              : 'Falta el código del grupo. Pídeselo a quien lleva la app.',
          ),
          formulario(
            [campo('nombre', 'Tu nombre', 'text', 'name', cuenta.nombre ?? ''), campo('codigo', 'Código del grupo', 'text', 'off')],
            'Unirme al grupo',
            (v) => cuenta.unirse(v.codigo, v.nombre),
          ),
          boton('Salir de la cuenta', () => void cuenta.salir(), 'boton--texto'),
        );
        return;
      case 'fuera': {
        const pestanas = document.createElement('div');
        pestanas.className = 'cuenta__pestanas';
        pestanas.setAttribute('role', 'group');
        for (const [m, texto] of [
          ['entrar', 'Entrar'],
          ['crear', 'Crear cuenta'],
        ] as const) {
          const b = boton(texto, () => {
            modo = m;
            pintar();
          });
          b.setAttribute('aria-pressed', String(modo === m));
          pestanas.append(b);
        }
        contenedor.append(
          parrafo('Para ver y subir las fotos del grupo. Solo las ve el grupo.'),
          pestanas,
          modo === 'entrar'
            ? formulario(
                [campo('correo', 'Correo', 'email', 'email'), campo('contrasena', 'Contraseña', 'password', 'current-password')],
                'Entrar',
                (v) => cuenta.entrar(v.correo, v.contrasena),
              )
            : formulario(
                [
                  campo('nombre', 'Tu nombre', 'text', 'name'),
                  campo('correo', 'Correo', 'email', 'email'),
                  campo('contrasena', 'Contraseña (mínimo 6)', 'password', 'new-password'),
                  campo('codigo', 'Código del grupo', 'text', 'off'),
                ],
                'Crear cuenta',
                (v) => cuenta.crear(v.nombre, v.correo, v.contrasena, v.codigo),
              ),
        );
      }
    }
  };

  cuenta.alCambiar(pintar);
  pintar();
}

function formulario(
  campos: HTMLElement[],
  textoBoton: string,
  enviar: (valores: Record<string, string>) => Promise<void>,
): HTMLFormElement {
  const f = document.createElement('form');
  f.className = 'cuenta__formulario';
  f.noValidate = true;
  const error = document.createElement('p');
  error.className = 'cuenta__error';
  error.setAttribute('role', 'alert');
  const b = document.createElement('button');
  b.type = 'submit';
  b.className = 'boton boton--principal';
  b.textContent = textoBoton;
  f.append(...campos, error, b);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const valores: Record<string, string> = {};
    for (const i of f.querySelectorAll('input')) valores[i.name] = i.value;
    if (Object.values(valores).some((v) => !v.trim())) {
      error.textContent = 'Rellena todos los campos.';
      return;
    }
    error.textContent = '';
    b.disabled = true;
    b.textContent = 'Un momento…';
    try {
      await enviar(valores);
    } catch (err) {
      error.textContent = (err as Error).message;
      b.disabled = false;
      b.textContent = textoBoton;
    }
  });
  return f;
}

function campo(nombre: string, etiqueta: string, tipo: string, autocompletar: string, valor = ''): HTMLElement {
  const label = document.createElement('label');
  label.className = 'cuenta__campo';
  const span = document.createElement('span');
  span.textContent = etiqueta;
  const input = document.createElement('input');
  input.name = nombre;
  input.type = tipo;
  input.setAttribute('autocomplete', autocompletar);
  input.value = valor;
  if (tipo === 'email') input.inputMode = 'email';
  if (nombre === 'codigo') input.autocapitalize = 'off';
  label.append(span, input);
  return label;
}

function parrafo(texto: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = 'ficha__nota';
  p.textContent = texto;
  return p;
}

function negrita(texto: string): HTMLElement {
  const b = document.createElement('strong');
  b.textContent = texto;
  return b;
}

function boton(texto: string, alPulsar: () => void, clase = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `boton ${clase}`.trim();
  b.textContent = texto;
  b.addEventListener('click', alPulsar);
  return b;
}
