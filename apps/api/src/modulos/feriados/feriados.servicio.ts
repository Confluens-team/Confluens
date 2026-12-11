import { hoyEnZonaEventos } from '@confluens/shared';

// Feriados nacionales de Argentina para el plazo de cancelación de RN-07: no son días hábiles
// (equipo, 11/12/2026). No hay tabla propia: se leen de una API pública y se guardan en memoria.
//
// - Fuente principal: ArgentinaDatos, que también trae los días puente.
// - Respaldo: Nager.Date, si la principal no responde. No trae los puentes.
// - Si ninguna responde se sigue con lo último que se obtuvo; si nunca se obtuvo nada, con una
//   lista vacía: el plazo se cuenta solo de lunes a viernes, como antes. No se rompe nada: el
//   plazo solo genera una advertencia para el personal.
//
// Los días puente cuentan como no hábiles: son días no laborables (equipo, 11/12/2026).

const URL_ARGENTINA_DATOS = (anio: number) => `https://api.argentinadatos.com/v1/feriados/${anio}`;
const URL_NAGER = (anio: number) => `https://date.nager.at/api/v3/PublicHolidays/${anio}/AR`;

// Los feriados de un año cambian poco (algún traslado o puente por decreto): con un día alcanza.
const VIGENCIA_EN_MS = 24 * 60 * 60 * 1000;
// Si las dos fuentes fallan, no se reintenta en cada pedido: se espera un rato.
const ESPERA_TRAS_FALLA_EN_MS = 10 * 60 * 1000;
const TIEMPO_MAXIMO_EN_MS = 5000;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

type Cache = { fechas: string[]; venceEn: number };
const cachePorAnio = new Map<number, Cache>();

async function leerJson(url: string): Promise<unknown> {
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(TIEMPO_MAXIMO_EN_MS) });
  if (!respuesta.ok) throw new Error(`${url} respondió ${respuesta.status}`);
  return respuesta.json();
}

// Solo se quedan las fechas con formato válido: lo que llega de afuera no se da por bueno.
function fechasDe(lista: unknown, campo: 'fecha' | 'date'): string[] {
  if (!Array.isArray(lista)) throw new Error('La respuesta no es una lista');
  const fechas = lista
    .map((item: unknown) => (item as Record<string, unknown> | null)?.[campo])
    .filter((fecha): fecha is string => typeof fecha === 'string' && FECHA.test(fecha));
  return [...new Set(fechas)].sort();
}

async function descargar(anio: number): Promise<string[]> {
  try {
    return fechasDe(await leerJson(URL_ARGENTINA_DATOS(anio)), 'fecha');
  } catch (errorPrincipal) {
    console.warn(
      `Feriados ${anio}: ArgentinaDatos no respondió, se usa Nager.Date`,
      errorPrincipal,
    );
    return fechasDe(await leerJson(URL_NAGER(anio)), 'date');
  }
}

/** Fechas (AAAA-MM-DD) de los feriados nacionales y días puente de un año. */
export async function feriadosDelAnio(anio: number, ahora: number = Date.now()): Promise<string[]> {
  const enCache = cachePorAnio.get(anio);
  if (enCache && enCache.venceEn > ahora) return enCache.fechas;
  try {
    const fechas = await descargar(anio);
    cachePorAnio.set(anio, { fechas, venceEn: ahora + VIGENCIA_EN_MS });
    return fechas;
  } catch (error) {
    console.error(`Feriados ${anio}: ninguna fuente respondió`, error);
    const fechas = enCache?.fechas ?? [];
    cachePorAnio.set(anio, { fechas, venceEn: ahora + ESPERA_TRAS_FALLA_EN_MS });
    return fechas;
  }
}

/**
 * Los feriados del año anterior, el actual y el siguiente (en la hora de Córdoba). Alcanza para el
 * plazo de cancelación, que solo importa cerca de la fecha del evento.
 */
export async function feriadosVigentes(ahora: Date = new Date()): Promise<string[]> {
  const anio = Number(hoyEnZonaEventos(ahora).slice(0, 4));
  const porAnio = await Promise.all(
    [anio - 1, anio, anio + 1].map((a) => feriadosDelAnio(a, ahora.getTime())),
  );
  return porAnio.flat();
}

/** Solo para tests: vacía lo guardado en memoria. */
export function olvidarFeriados(): void {
  cachePorAnio.clear();
}
