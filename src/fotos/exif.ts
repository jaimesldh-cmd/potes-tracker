/**
 * Lector mínimo de EXIF de JPEG, sin librerías: solo lo que hace falta para situar
 * una foto en la ruta (posición GPS y hora a la que se hizo).
 */

export interface DatosFoto {
  lat: number | null;
  lon: number | null;
  /** Hora de la foto (UTC). Sin zona en el EXIF, se toma la hora de Madrid. */
  fecha: Date | null;
}

const VACIO: DatosFoto = { lat: null, lon: null, fecha: null };
const TAMANO: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

export function leerExif(buffer: ArrayBuffer): DatosFoto {
  try {
    return leer(new DataView(buffer));
  } catch {
    return VACIO;
  }
}

function leer(v: DataView): DatosFoto {
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return VACIO;
  let p = 2;
  while (p + 4 <= v.byteLength) {
    if (v.getUint8(p) !== 0xff) return VACIO;
    const marca = v.getUint8(p + 1);
    const largo = v.getUint16(p + 2);
    // APP1 con «Exif\0\0»
    if (marca === 0xe1 && v.getUint32(p + 4) === 0x45786966 && v.getUint16(p + 8) === 0) {
      return leerTiff(v, p + 10);
    }
    if (marca === 0xda) return VACIO; // empieza la imagen: ya no hay EXIF
    p += 2 + largo;
  }
  return VACIO;
}

function leerTiff(v: DataView, base: number): DatosFoto {
  const intel = v.getUint16(base) === 0x4949;
  const u16 = (o: number) => v.getUint16(base + o, intel);
  const u32 = (o: number) => v.getUint32(base + o, intel);
  if (u16(2) !== 42) return VACIO;

  /** Etiquetas de un IFD: número de etiqueta → [tipo, cuántos, posición del valor]. */
  const ifd = (o: number) => {
    const etiquetas = new Map<number, [number, number, number]>();
    const n = u16(o);
    for (let i = 0; i < n; i++) {
      const e = o + 2 + i * 12;
      const tipo = u16(e + 2);
      const cuantos = u32(e + 4);
      const bytes = (TAMANO[tipo] ?? 1) * cuantos;
      etiquetas.set(u16(e), [tipo, cuantos, bytes <= 4 ? e + 8 : u32(e + 8)]);
    }
    return etiquetas;
  };
  const texto = (e: [number, number, number] | undefined) => {
    if (!e) return null;
    let s = '';
    for (let i = 0; i < e[1]; i++) {
      const c = v.getUint8(base + e[2] + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s.trim() || null;
  };
  const racionales = (e: [number, number, number] | undefined) => {
    if (!e || e[0] !== 5) return null;
    const r: number[] = [];
    for (let i = 0; i < e[1]; i++) {
      const den = u32(e[2] + i * 8 + 4);
      r.push(den ? u32(e[2] + i * 8) / den : 0);
    }
    return r;
  };

  const ifd0 = ifd(u32(4));
  let fecha: Date | null = null;
  const punteroExif = ifd0.get(0x8769);
  if (punteroExif) {
    const exif = ifd(u32(punteroExif[2]));
    fecha = fechaExif(texto(exif.get(0x9003)) ?? texto(ifd0.get(0x0132)), texto(exif.get(0x9011)));
  } else {
    fecha = fechaExif(texto(ifd0.get(0x0132)), null);
  }

  let lat: number | null = null;
  let lon: number | null = null;
  const punteroGps = ifd0.get(0x8825);
  if (punteroGps) {
    const gps = ifd(u32(punteroGps[2]));
    const la = racionales(gps.get(2));
    const lo = racionales(gps.get(4));
    if (la?.length === 3 && lo?.length === 3) {
      lat = (la[0] + la[1] / 60 + la[2] / 3600) * (texto(gps.get(1)) === 'S' ? -1 : 1);
      lon = (lo[0] + lo[1] / 60 + lo[2] / 3600) * (texto(gps.get(3)) === 'W' ? -1 : 1);
      // 0,0 es «sin posición» en muchas cámaras.
      if (lat === 0 && lon === 0) lat = lon = null;
    }
  }
  return { lat, lon, fecha };
}

/** «2023:11:09 13:05:00» (+ «+01:00» si lo hay) → Date. Sin zona, hora de Madrid. */
export function fechaExif(s: string | null, zona: string | null): Date | null {
  const m = s?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const [a, mes, d, h, mi, se] = m.slice(1).map(Number);
  if (a < 1990) return null;
  const local = Date.UTC(a, mes - 1, d, h, mi, se);
  const z = zona?.match(/^([+-])(\d{2}):(\d{2})$/);
  if (z) {
    const minutos = (Number(z[2]) * 60 + Number(z[3])) * (z[1] === '-' ? -1 : 1);
    return new Date(local - minutos * 60_000);
  }
  return new Date(local - desfaseMadrid(local) * 60_000);
}

/** Minutos que Madrid va por delante de UTC en ese momento (60 en invierno, 120 en verano). */
function desfaseMadrid(utc: number): number {
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(utc));
  const n = (t: string) => Number(partes.find((p) => p.type === t)!.value);
  const enMadrid = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'));
  return Math.round((enMadrid - Math.floor(utc / 60_000) * 60_000) / 60_000);
}
