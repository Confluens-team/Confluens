import { ZONA_HORARIA_EVENTOS } from '@confluens/shared';

// RN-07: un evento Reservado se cancela con un mínimo de 48 horas hábiles de anticipación
// (equipo, 09/12/2026; antes eran 48 horas corridas). Hábiles = de lunes a viernes: los sábados y
// domingos no cuentan. Los feriados tampoco deberían contar, pero el sistema no tiene calendario
// de feriados y por decisión del equipo no se controlan (pendientes.md).
//
// Se cuentan como dos días hábiles hacia atrás desde el inicio, a la misma hora. Para un evento de
// lunes a viernes es lo mismo que contar 48 horas hábiles; para uno de sábado o domingo da el
// límite más tardío de las dos lecturas (art. 37 de la Ley 24.240: ante la duda, la más favorable
// al consumidor). Ejemplos: lunes 10:00 → jueves 10:00; sábado 15:00 → jueves 15:00.
export const DIAS_HABILES_PARA_CANCELAR = 2;

const UN_DIA_EN_MS = 24 * 60 * 60 * 1000;

const diaDeLaSemana = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA_HORARIA_EVENTOS,
  weekday: 'short',
});

// El día se mira en la hora de Córdoba: las 22:00 de un viernes local ya son sábado en UTC.
export function esDiaHabil(instante: Date): boolean {
  const dia = diaDeLaSemana.format(instante);
  return dia !== 'Sat' && dia !== 'Sun';
}

// Último instante en que todavía se puede cancelar un evento que empieza en `inicio`. Restar días
// de 24 horas es exacto porque Argentina no tiene horario de verano.
export function limiteDeCancelacion(inicio: Date): Date {
  let limite = inicio.getTime();
  let habiles = 0;
  while (habiles < DIAS_HABILES_PARA_CANCELAR) {
    limite -= UN_DIA_EN_MS;
    if (esDiaHabil(new Date(limite))) habiles += 1;
  }
  return new Date(limite);
}
