import { describe, expect, it } from 'vitest';

import { esDiaHabil, limiteDeCancelacion } from './plazo-de-cancelacion.js';

// Horas en UTC: Córdoba es UTC-3, así que 13:00Z son las 10:00 locales. Semana del 16/11/2026,
// que empieza un lunes.
const enCordoba = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00-03:00`);

describe('limiteDeCancelacion (RN-07, 48 horas hábiles)', () => {
  it.each([
    ['martes', '2026-11-17', 'el viernes', '2026-11-13'],
    ['miércoles', '2026-11-18', 'el lunes', '2026-11-16'],
    ['viernes', '2026-11-20', 'el miércoles', '2026-11-18'],
  ])('un evento del %s a las 10 se cancela hasta %s a las 10', (_dia, fecha, _hasta, limite) => {
    expect(limiteDeCancelacion(enCordoba(fecha, '10:00'))).toEqual(enCordoba(limite, '10:00'));
  });

  it('un evento del lunes salta el fin de semana y se cancela hasta el jueves', () => {
    expect(limiteDeCancelacion(enCordoba('2026-11-16', '10:00'))).toEqual(
      enCordoba('2026-11-12', '10:00'),
    );
  });

  it.each([
    ['sábado', '2026-11-21'],
    ['domingo', '2026-11-22'],
  ])('un evento del %s se cancela hasta el jueves a la misma hora', (_dia, fecha) => {
    expect(limiteDeCancelacion(enCordoba(fecha, '15:00'))).toEqual(
      enCordoba('2026-11-19', '15:00'),
    );
  });

  it('mira el día en la hora de Córdoba, no en UTC', () => {
    // Lunes 22:00 en Córdoba es martes 01:00 en UTC: el límite es el jueves 22:00 local.
    expect(limiteDeCancelacion(enCordoba('2026-11-16', '22:00'))).toEqual(
      enCordoba('2026-11-12', '22:00'),
    );
  });
});

describe('esDiaHabil', () => {
  it('de lunes a viernes es hábil; sábado y domingo no', () => {
    expect(esDiaHabil(enCordoba('2026-11-20', '23:30'))).toBe(true); // viernes
    expect(esDiaHabil(enCordoba('2026-11-21', '00:30'))).toBe(false); // sábado
    expect(esDiaHabil(enCordoba('2026-11-22', '12:00'))).toBe(false); // domingo
    expect(esDiaHabil(enCordoba('2026-11-23', '00:00'))).toBe(true); // lunes
  });
});
