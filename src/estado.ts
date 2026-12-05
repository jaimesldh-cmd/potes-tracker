import type { Ruta } from './store/tipos';

/**
 * Estado de la interfaz: qué rutas hay, cuáles se ven y cuál está seleccionada.
 * El mapa y el panel se suscriben y se repintan cuando cambia.
 * Las rutas ocultas se recuerdan en el dispositivo (las nuevas salen visibles).
 */

const CLAVE_OCULTAS = 'potes-tracker:rutas-ocultas';

export class Estado {
  rutas: Ruta[] = [];
  visibles = new Set<string>();
  seleccionada: string | null = null;
  private oyentes = new Set<() => void>();

  cargar(rutas: Ruta[]): void {
    this.rutas = rutas;
    const ocultas = leerOcultas();
    this.visibles = new Set(rutas.map((r) => r.id).filter((id) => !ocultas.has(id)));
    this.avisar();
  }

  ruta(id: string | null): Ruta | undefined {
    return id === null ? undefined : this.rutas.find((r) => r.id === id);
  }

  get rutaSeleccionada(): Ruta | undefined {
    return this.ruta(this.seleccionada);
  }

  esVisible(id: string): boolean {
    return this.visibles.has(id);
  }

  fijarVisible(id: string, visible: boolean): void {
    if (visible) this.visibles.add(id);
    else this.visibles.delete(id);
    // Si se oculta la ruta seleccionada, se cierra su ficha.
    if (!visible && this.seleccionada === id) this.seleccionada = null;
    this.guardarYAvisar();
  }

  mostrarTodas(): void {
    this.visibles = new Set(this.rutas.map((r) => r.id));
    this.guardarYAvisar();
  }

  ocultarTodas(): void {
    this.visibles.clear();
    this.seleccionada = null;
    this.guardarYAvisar();
  }

  /** «Solo esta»: oculta las demás. */
  soloEsta(id: string): void {
    this.visibles = new Set([id]);
    this.guardarYAvisar();
  }

  seleccionar(id: string | null): void {
    if (id !== null) this.visibles.add(id); // una ruta seleccionada siempre se ve
    this.seleccionada = id;
    this.guardarYAvisar();
  }

  alCambiar(oyente: () => void): () => void {
    this.oyentes.add(oyente);
    return () => this.oyentes.delete(oyente);
  }

  private guardarYAvisar(): void {
    const ocultas = this.rutas.map((r) => r.id).filter((id) => !this.visibles.has(id));
    try {
      localStorage.setItem(CLAVE_OCULTAS, JSON.stringify(ocultas));
    } catch {
      // Sin almacenamiento: no se recuerda, pero funciona.
    }
    this.avisar();
  }

  private avisar(): void {
    for (const o of this.oyentes) o();
  }
}

function leerOcultas(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_OCULTAS) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
