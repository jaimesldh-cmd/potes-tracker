import type { Ruta } from './store/tipos';

/**
 * Estado de la interfaz: qué rutas hay, cuáles se ven y cuál está seleccionada.
 * El mapa y el panel se suscriben y se repintan cuando cambia.
 * Las rutas ocultas se recuerdan en el dispositivo (las nuevas salen visibles).
 */

const CLAVE_OCULTAS = 'potes-tracker:rutas-ocultas';

export class Estado {
  /** Las rutas que se ven en la app (todas menos las que ha quitado el administrador). */
  rutas: Ruta[] = [];
  /** Todas las del proyecto, quitadas incluidas (para poder recuperarlas). */
  todas: Ruta[] = [];
  quitadas = new Set<string>();
  visibles = new Set<string>();
  seleccionada: string | null = null;
  private oyentes = new Set<() => void>();

  cargar(rutas: Ruta[], quitadas: Set<string> = new Set()): void {
    this.todas = rutas;
    this.quitadas = new Set(quitadas);
    this.rutas = rutas.filter((r) => !this.quitadas.has(r.id));
    const ocultas = leerOcultas();
    this.visibles = new Set(this.rutas.map((r) => r.id).filter((id) => !ocultas.has(id)));
    this.avisar();
  }

  /** El administrador ha quitado o recuperado rutas. */
  fijarQuitadas(quitadas: Set<string>): void {
    // Si no cambia nada (lo normal al abrir la app), no se avisa: avisar reabre la ficha.
    if (quitadas.size === this.quitadas.size && [...quitadas].every((id) => this.quitadas.has(id))) return;
    const antes = new Set(this.rutas.map((r) => r.id));
    this.quitadas = new Set(quitadas);
    this.rutas = this.todas.filter((r) => !this.quitadas.has(r.id));
    // Las recuperadas vuelven visibles; las quitadas dejan de estar seleccionadas.
    for (const r of this.rutas) if (!antes.has(r.id)) this.visibles.add(r.id);
    for (const id of this.quitadas) this.visibles.delete(id);
    if (this.seleccionada && this.quitadas.has(this.seleccionada)) this.seleccionada = null;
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
