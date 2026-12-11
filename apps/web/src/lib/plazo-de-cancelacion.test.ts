import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  cancelacionFueraDePlazo,
  esDiaHabil,
  limiteDeCancelacion,
  textoDelLimite,
} from './plazo-de-cancelacion';

// Horas en UTC: Córdoba es UTC-3, así que 13:00Z son las 10:00 locales. Semana del 16/11/2026,
// que empieza un lunes.
const enCordoba = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00-03:00`);
const SIN_FERIADOS = new Set<string>();

describe('limiteDeCancelacion (RN-07, 48 horas hábiles)', () => {
  it.each([
    ['martes', 'el viernes', '2026-11-17', '2026-11-13'],
    ['miércoles', 'el lunes', '2026-11-18', '2026-11-16'],
    ['viernes', 'el miércoles', '2026-11-20', '2026-11-18'],
  ])('un evento del %s a las 10 se cancela hasta %s a las 10', (_dia, _hasta, fecha, limite) => {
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

describe('cancelacionFueraDePlazo', () => {
  // Evento del lunes 16/11 a las 10; el límite es el jueves 12/11 a las 10.
  const inicio = '2026-11-16T13:00:00.000Z';

  it('justo en el límite todavía está dentro del plazo', () => {
    expect(cancelacionFueraDePlazo(inicio, SIN_FERIADOS, enCordoba('2026-11-12', '10:00'))).toBe(
      false,
    );
  });

  it('un segundo después ya está fuera de plazo', () => {
    expect(
      cancelacionFueraDePlazo(inicio, SIN_FERIADOS, new Date('2026-11-12T13:00:01.000Z')),
    ).toBe(true);
  });

  it('el viernes está fuera de plazo aunque falten más de 48 horas corridas', () => {
    expect(cancelacionFueraDePlazo(inicio, SIN_FERIADOS, enCordoba('2026-11-13', '09:00'))).toBe(
      true,
    );
  });
});

describe('textoDelLimite', () => {
  it('dice el día y la hora en Córdoba', () => {
    expect(textoDelLimite(enCordoba('2026-11-12', '10:00'))).toBe('jueves 12/11 a las 10:00');
    // 01:30 UTC del viernes son las 22:30 del jueves en Córdoba.
    expect(textoDelLimite(new Date('2026-11-13T01:30:00.000Z'))).toBe('jueves 12/11 a las 22:30');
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

// Feriados nacionales y días puente: no son hábiles (equipo, 11/12/2026). Se fija la fecha actual
// con el reloj de Vitest y se prueba cancelar alrededor de feriados reales de 2026 (ArgentinaDatos).
describe('cancelacionFueraDePlazo con la fecha actual fijada, alrededor de un feriado', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const hoyEs = (fecha: string, hora: string) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(enCordoba(fecha, hora));
  };

  describe('Navidad (viernes 25/12/2026) antes de un evento del lunes 28/12 a las 10', () => {
    const navidad = new Set(['2026-12-25']);
    const lunes28 = enCordoba('2026-12-28', '10:00');

    it('Navidad no cuenta: el límite es el miércoles 23/12 a las 10', () => {
      expect(limiteDeCancelacion(lunes28, navidad)).toEqual(enCordoba('2026-12-23', '10:00'));
    });

    it('el miércoles 23/12 a las 9 todavía está en plazo', () => {
      hoyEs('2026-12-23', '09:00');
      expect(cancelacionFueraDePlazo(lunes28, navidad)).toBe(false);
    });

    it('el miércoles 23/12 a las 10:01 ya está fuera de plazo', () => {
      hoyEs('2026-12-23', '10:01');
      expect(cancelacionFueraDePlazo(lunes28, navidad)).toBe(true);
    });

    it('el jueves 24/12 está fuera de plazo (contando Navidad como hábil, no lo estaría)', () => {
      hoyEs('2026-12-24', '09:00');
      expect(cancelacionFueraDePlazo(lunes28, navidad)).toBe(true);
      expect(cancelacionFueraDePlazo(lunes28, SIN_FERIADOS)).toBe(false);
    });
  });

  describe('puente del lunes 7/12 y feriado del martes 8/12/2026, evento del miércoles 9/12 a las 10', () => {
    const findeLargo = new Set(['2026-12-07', '2026-12-08']);
    const miercoles9 = enCordoba('2026-12-09', '10:00');

    it('el puente y el feriado no cuentan: el límite es el jueves 3/12 a las 10', () => {
      expect(limiteDeCancelacion(miercoles9, findeLargo)).toEqual(enCordoba('2026-12-03', '10:00'));
    });

    it('el jueves 3/12 a las 9 todavía está en plazo', () => {
      hoyEs('2026-12-03', '09:00');
      expect(cancelacionFueraDePlazo(miercoles9, findeLargo)).toBe(false);
    });

    it('del viernes 4/12 en adelante ya está fuera de plazo', () => {
      for (const dia of ['2026-12-04', '2026-12-05', '2026-12-07', '2026-12-08']) {
        hoyEs(dia, '09:00');
        expect(cancelacionFueraDePlazo(miercoles9, findeLargo), dia).toBe(true);
      }
    });
  });

  it('sin la lista de feriados (la API no respondió) cuenta solo de lunes a viernes', () => {
    expect(limiteDeCancelacion(enCordoba('2026-12-28', '10:00'))).toEqual(
      enCordoba('2026-12-24', '10:00'),
    );
  });
});

describe('esDiaHabil con feriados', () => {
  it('un feriado de lunes a viernes no es hábil, el día anterior sí', () => {
    const navidad = new Set(['2026-12-25']);
    expect(esDiaHabil(enCordoba('2026-12-25', '12:00'), navidad)).toBe(false);
    expect(esDiaHabil(enCordoba('2026-12-24', '23:30'), navidad)).toBe(true);
  });
});
