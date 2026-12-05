import type { ArchivoRutas, Ruta } from './tipos';

/**
 * Acceso a las rutas. Hoy solo hay una implementación, de solo lectura, que lee las
 * rutas preparadas del proyecto. Con cuentas (fase 6) se añadiría otra con servidor
 * sin tocar la interfaz.
 */
export interface RouteStore {
  listar(): Promise<Ruta[]>;
}

export class RutasDelProyecto implements RouteStore {
  private cache: Promise<Ruta[]> | null = null;

  constructor(private readonly url = `${import.meta.env.BASE_URL}data/rutas.procesadas.json`) {}

  listar(): Promise<Ruta[]> {
    this.cache ??= fetch(this.url)
      .then((r) => {
        if (!r.ok) throw new Error(`No se han podido cargar las rutas (${r.status}).`);
        return r.json() as Promise<ArchivoRutas>;
      })
      .then((archivo) => archivo.rutas)
      .catch((e) => {
        this.cache = null; // reintentar la próxima vez
        throw e;
      });
    return this.cache;
  }
}
