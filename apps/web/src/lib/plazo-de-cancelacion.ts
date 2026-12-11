import { hoyEnZonaEventos, ZONA_HORARIA_EVENTOS } from '@confluens/shared';

// RN-07: el cliente puede cancelar un evento Reservado hasta 48 horas hábiles antes de su inicio
// (equipo, 09/12/2026; antes eran 48 horas corridas). Hábiles = de lunes a viernes que no sean
// feriado nacional ni día puente (equipo, 11/12/2026). Los feriados los da GET /feriados, que los
// lee de ArgentinaDatos; sin ellos (la API no respondió) se cuenta solo de lunes a viernes.
//
// Se cuentan como dos días hábiles hacia atrás desde el inicio, a la misma hora. Para un evento de
// lunes a viernes es lo mismo que contar 48 horas hábiles; para uno de sábado o domingo da el
// límite más tardío de las dos lecturas (art. 37 de la Ley 24.240: ante la duda, la más favorable
// al consumidor). Ejemplos: lunes 10:00 → jueves 10:00; sábado 15:00 → jueves 15:00.
//
// La cancelación la registra el responsable de eventos, no el cliente, así que el plazo no la
// bloquea: la API cancela igual y la web solo le advierte que está fuera de plazo (equipo,
// 11/12/2026).
export const DIAS_HABILES_PARA_CANCELAR = 2;

const UN_DIA_EN_MS = 24 * 60 * 60 * 1000;

const diaDeLaSemana = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_HORARIA_EVENTOS,
  weekday: 'short',
});

const SIN_FERIADOS: ReadonlySet<string> = new Set();

// El día se mira en la hora de Córdoba: las 22:00 de un viernes local ya son sábado en UTC.
// `feriados`: fechas AAAA-MM-DD de los feriados y días puente.
export function esDiaHabil(instante: Date, feriados: ReadonlySet<string> = SIN_FERIADOS): boolean {
  const dia = diaDeLaSemana.format(instante);
  if (dia === 'Sat' || dia === 'Sun') return false;
  return !feriados.has(hoyEnZonaEventos(instante));
}

// Último instante en que todavía se puede cancelar un evento que empieza en `inicio`. Restar días
// de 24 horas es exacto porque Argentina no tiene horario de verano.
export function limiteDeCancelacion(
  inicio: Date,
  feriados: ReadonlySet<string> = SIN_FERIADOS,
): Date {
  let limite = inicio.getTime();
  let habiles = 0;
  while (habiles < DIAS_HABILES_PARA_CANCELAR) {
    limite -= UN_DIA_EN_MS;
    if (esDiaHabil(new Date(limite), feriados)) habiles += 1;
  }
  return new Date(limite);
}

const formatoDelLimite = new Intl.DateTimeFormat('es-AR', {
  timeZone: ZONA_HORARIA_EVENTOS,
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

// El límite en palabras, en la hora de Córdoba: «jueves 12/11 a las 10:00».
export function textoDelLimite(limite: Date): string {
  const partes = Object.fromEntries(
    formatoDelLimite.formatToParts(limite).map(({ type, value }) => [type, value]),
  );
  return `${partes.weekday} ${partes.day}/${partes.month} a las ${partes.hour}:${partes.minute}`;
}

// Si cancelar ahora queda fuera del plazo de RN-07. `inicio` llega de la API como texto ISO.
export function cancelacionFueraDePlazo(
  inicio: Date | string,
  feriados: ReadonlySet<string> = SIN_FERIADOS,
  ahora: Date = new Date(),
): boolean {
  return ahora > limiteDeCancelacion(new Date(inicio), feriados);
}
