import type { IdCapa } from '../capas/tipos';
import { traducir } from './cuenta';
import { grupoConfigurado, supabase } from './supabase';

/**
 * Cosas del mapa cambiadas a mano (CLAUDE.md 6.9): alguien del grupo añade una que no
 * sale (un refugio, una fuente, un pueblo…), marca una como «ya no está» o le cambia el nombre. Tiene que valer sin cobertura: el
 * cambio se guarda en el móvil y se sube cuando vuelve la señal.
 */

export interface CambioSitio {
  /** uuid que pone el móvil (subirlo dos veces no lo repite). */
  id: string;
  capa: IdCapa;
  accion: 'anadido' | 'quitado' | 'renombrado';
  lat: number;
  lon: number;
  nombre: string | null;
  /** Si es «quitado» o «renombrado»: el sitio que cambia (id de OSM o m-<id> de uno añadido). */
  sitio: string | null;
  autor: string | null;
  autor_nombre: string | null;
  cuando: string;
  /** Aún sin subir (sin cobertura). */
  pendiente?: boolean;
}

const CLAVE_SUBIDOS = 'potes-tracker:sitios-a-mano';
const CLAVE_PENDIENTES = 'potes-tracker:sitios-pendientes';

function leer(clave: string): CambioSitio[] {
  try {
    const v = JSON.parse(localStorage.getItem(clave) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as CambioSitio[]) : [];
  } catch {
    return [];
  }
}

function escribir(clave: string, lista: CambioSitio[]): void {
  try {
    localStorage.setItem(clave, JSON.stringify(lista));
  } catch {
    // sin almacenamiento
  }
}

/** El id con el que sale en el mapa un sitio añadido a mano. */
export function idSitioAMano(c: CambioSitio): string {
  return `m-${c.id}`;
}

export class SitiosAMano {
  private oyentes: (() => void)[] = [];
  private subiendo = false;
  /** Se pidió subir mientras ya se estaba subiendo (p. ej. vuelve la cobertura a mitad). */
  private otraVez = false;

  constructor() {
    window.addEventListener('online', () => void this.sincronizar());
  }

  alCambiar(fn: () => void): void {
    this.oyentes.push(fn);
  }

  private avisar(): void {
    for (const fn of this.oyentes) fn();
  }

  /** Todos los cambios: los de Supabase y los que esperan cobertura. */
  cambios(): CambioSitio[] {
    const pendientes = leer(CLAVE_PENDIENTES).map((c) => ({ ...c, pendiente: true }));
    const ids = new Set(pendientes.map((c) => c.id));
    return [...leer(CLAVE_SUBIDOS).filter((c) => !ids.has(c.id)), ...pendientes];
  }

  /** Añade un sitio o marca uno como «ya no está». Se guarda ya; se sube si hay red. */
  async guardar(c: Omit<CambioSitio, 'id' | 'cuando' | 'pendiente'>): Promise<void> {
    const cambio: CambioSitio = { ...c, id: crypto.randomUUID(), cuando: new Date().toISOString() };
    escribir(CLAVE_PENDIENTES, [...leer(CLAVE_PENDIENTES), cambio]);
    this.avisar();
    await this.sincronizar();
  }

  /** Deshace un cambio (quien lo hizo o el administrador). */
  async deshacer(id: string): Promise<void> {
    const pendientes = leer(CLAVE_PENDIENTES);
    if (pendientes.some((c) => c.id === id)) {
      escribir(
        CLAVE_PENDIENTES,
        pendientes.filter((c) => c.id !== id),
      );
    } else {
      const sb = await supabase();
      const { error } = await sb.from('sitios').delete().eq('id', id);
      if (error) throw new Error(traducir(error.message));
      escribir(
        CLAVE_SUBIDOS,
        leer(CLAVE_SUBIDOS).filter((c) => c.id !== id),
      );
    }
    this.avisar();
  }

  /** Sube lo pendiente y baja la lista al día. Sin red no hace nada (vale lo guardado). */
  async sincronizar(): Promise<void> {
    if (!grupoConfigurado()) return;
    if (this.subiendo) {
      this.otraVez = true;
      return;
    }
    this.subiendo = true;
    try {
      const sb = await supabase();
      for (const c of leer(CLAVE_PENDIENTES)) {
        const { pendiente: _p, autor: _a, ...fila } = c;
        const { error } = await sb.from('sitios').insert(fila);
        // 23505: ya estaba subido. Otro error (sin red, sin cuenta): se reintenta luego.
        if (error && error.code !== '23505') break;
        escribir(
          CLAVE_PENDIENTES,
          leer(CLAVE_PENDIENTES).filter((p) => p.id !== c.id),
        );
      }
      const { data, error } = await sb
        .from('sitios')
        .select('id, capa, accion, lat, lon, nombre, sitio, autor, autor_nombre, cuando')
        .order('cuando');
      if (!error && data) escribir(CLAVE_SUBIDOS, data as CambioSitio[]);
    } catch {
      // sin conexión
    } finally {
      this.subiendo = false;
      this.avisar();
    }
    if (this.otraVez) {
      this.otraVez = false;
      await this.sincronizar();
    }
  }
}
