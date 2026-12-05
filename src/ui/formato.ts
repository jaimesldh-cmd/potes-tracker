/** Números y fechas en formato español: 10,8 km; 1.020 m; 3 ago 2025. */

/** Agrupa los miles con punto siempre (Intl en es-ES no agrupa los de 4 cifras). */
export function numero(n: number, decimales = 0): string {
  const [entera, decimal] = Math.abs(n).toFixed(decimales).split('.');
  const conPuntos = entera.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '−' : ''}${conPuntos}${decimal ? `,${decimal}` : ''}`;
}

export function kilometros(metros: number): string {
  return `${numero(metros / 1000, 1)} km`;
}

export function desnivel(subida: number, bajada: number): string {
  return `+${numero(subida)} / −${numero(bajada)} m`;
}

export function duracion(segundos: number | null): string {
  if (segundos === null) return '—';
  const minutos = Math.round(segundos / 60);
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** «3 ago 2025», en hora de España. */
export function fecha(iso: string | null): string {
  if (!iso) return '—';
  const partes = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).formatToParts(new Date(iso));
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value);
  return `${v('day')} ${MESES[v('month') - 1]} ${v('year')}`;
}
