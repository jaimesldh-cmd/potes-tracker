import { grupoConfigurado, supabase } from './supabase';

/**
 * Cuenta del grupo: correo, nombre y contraseña, más el código del grupo (que el
 * dueño pasa por WhatsApp). Sin código, la cuenta no ve ni sube fotos.
 */

export type EstadoCuenta =
  /** Supabase aún no está configurado. */
  | 'sin-configurar'
  | 'cargando'
  | 'fuera'
  /** Ha entrado pero aún no ha puesto el código del grupo. */
  | 'sin-codigo'
  | 'dentro';

const CLAVE_MIEMBRO = 'potes-tracker:miembro';

export class Cuenta {
  estado: EstadoCuenta = grupoConfigurado() ? 'cargando' : 'sin-configurar';
  id: string | null = null;
  nombre: string | null = null;
  /** El administrador del grupo (el dueño de la app). */
  admin = false;
  /** Estaba en el grupo, pero el código ha cambiado o le han quitado: tiene que poner el nuevo. */
  codigoCambiado = false;
  private oyentes: (() => void)[] = [];

  alCambiar(fn: () => void): void {
    this.oyentes.push(fn);
  }

  private fijar(estado: EstadoCuenta, id: string | null = this.id, nombre: string | null = this.nombre, admin = this.admin): void {
    this.estado = estado;
    this.id = id;
    this.nombre = nombre;
    this.admin = estado === 'dentro' && admin;
    try {
      if (estado === 'dentro') localStorage.setItem(CLAVE_MIEMBRO, JSON.stringify({ id, nombre, admin: this.admin }));
      else if (estado !== 'cargando') localStorage.removeItem(CLAVE_MIEMBRO);
    } catch {
      // sin almacenamiento
    }
    for (const fn of this.oyentes) fn();
  }

  /** Al abrir la app: ¿hay sesión guardada? */
  async iniciar(): Promise<void> {
    if (!grupoConfigurado()) return;
    try {
      const sb = await supabase();
      const { data } = await sb.auth.getSession();
      if (!data.session) return this.fijar('fuera', null, null, false);
      await this.comprobarMiembro(data.session.user.id);
    } catch {
      // Sin conexión: si la última vez era del grupo, lo sigue siendo.
      const guardado = leerMiembro();
      if (guardado) this.fijar('dentro', guardado.id, guardado.nombre, !!guardado.admin);
      else this.fijar('fuera', null, null, false);
    }
  }

  private async comprobarMiembro(id: string): Promise<void> {
    const sb = await supabase();
    const { data, error } = await sb.from('miembros').select('nombre, admin, dentro').eq('id', id).maybeSingle();
    if (error) throw error;
    // Fuera del grupo, la regla de la tabla no deja ver ninguna fila: no se puede saber
    // si es nuevo o si se ha cambiado el código; se recuerda si antes estaba dentro.
    const estabaDentro = this.estado === 'dentro' || leerMiembro()?.id === id;
    if (data && (data.dentro || data.admin)) {
      this.codigoCambiado = false;
      this.fijar('dentro', id, data.nombre as string, data.admin as boolean);
    } else {
      this.codigoCambiado = estabaDentro;
      this.fijar('sin-codigo', id, (data?.nombre as string | undefined) ?? this.nombre, false);
    }
  }

  /** Al volver a la app: ¿sigue en el grupo? (el administrador puede haber cambiado el código). */
  async recomprobar(): Promise<void> {
    if (this.estado !== 'dentro' || !this.id || !navigator.onLine) return;
    try {
      await this.comprobarMiembro(this.id);
    } catch {
      // sin conexión: se queda como estaba
    }
  }

  async entrar(correo: string, contrasena: string): Promise<void> {
    const sb = await supabase();
    const { data, error } = await sb.auth.signInWithPassword({ email: correo.trim(), password: contrasena });
    if (error) throw new Error(traducir(error.message));
    await this.comprobarMiembro(data.user.id);
  }

  async crear(nombre: string, correo: string, contrasena: string, codigo: string): Promise<void> {
    if (!nombre.trim()) throw new Error('Pon tu nombre, para que el grupo sepa de quién son las fotos.');
    const sb = await supabase();
    const { data, error } = await sb.auth.signUp({
      email: correo.trim(),
      password: contrasena,
      options: { data: { nombre: nombre.trim() } },
    });
    if (error) throw new Error(traducir(error.message));
    if (!data.session) {
      throw new Error('La cuenta se ha creado, pero hay que confirmarla por correo. Avisa a quien lleva la app.');
    }
    this.fijar('sin-codigo', data.session.user.id, null);
    await this.unirse(codigo, nombre);
  }

  /** Pone el código del grupo. */
  async unirse(codigo: string, nombre: string): Promise<void> {
    const sb = await supabase();
    const { data, error } = await sb.rpc('unirse_al_grupo', { codigo: codigo.trim(), nombre: nombre.trim() });
    if (error) throw new Error(traducir(error.message));
    if (data !== true) throw new Error('Ese código no es el del grupo. Pídeselo a quien lleva la app.');
    if (this.id) await this.comprobarMiembro(this.id);
    else this.fijar('dentro', this.id, nombre.trim());
  }

  async salir(): Promise<void> {
    try {
      await (await supabase()).auth.signOut();
    } finally {
      this.fijar('fuera', null, null, false);
    }
  }
}

function leerMiembro(): { id: string; nombre: string; admin?: boolean } | null {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_MIEMBRO) ?? 'null') as { id: string; nombre: string; admin?: boolean } | null;
  } catch {
    return null;
  }
}

/** Mensajes de Supabase, en español y para cualquiera. */
export function traducir(mensaje: string): string {
  const m = mensaje.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
  if (m.includes('already registered') || m.includes('already been registered')) {
    return 'Ya hay una cuenta con ese correo: entra con tu contraseña.';
  }
  if (m.includes('password') && (m.includes('at least') || m.includes('characters'))) {
    return 'La contraseña tiene que tener al menos 6 caracteres.';
  }
  if (m.includes('email') && m.includes('invalid')) return 'Ese correo no parece bien escrito.';
  if (m.includes('email not confirmed')) return 'Falta confirmar el correo. Avisa a quien lleva la app.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Demasiados intentos. Espera un poco y vuelve a probar.';
  if (m.includes('fetch') || m.includes('network')) return 'Sin conexión. Prueba cuando tengas cobertura.';
  return 'Algo ha fallado. Vuelve a probar en un rato.';
}
