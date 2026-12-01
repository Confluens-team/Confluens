import { describe, expect, it } from 'vitest';

import {
  aplicarModalidad,
  hoyEnZonaEventos,
  mesesHastaEvento,
  porcentajeDelDia,
  porcentajesDelServicio,
  porcentajesHastaEvento,
  proyectarPrecio,
  proyectarPrecioPorMeses,
} from './precios.js';

describe('aplicarModalidad (RN-11)', () => {
  it('normal no suma recargo', () => {
    expect(aplicarModalidad('10500.00', 'Normal')).toBe('10500.00');
  });

  it('continuo suma 20% y en mesas 30% sobre el precio base', () => {
    expect(aplicarModalidad('10500', 'Continuo')).toBe('12600.00');
    expect(aplicarModalidad(10500, 'EnMesa')).toBe('13650.00');
  });

  it('redondea al centavo', () => {
    expect(aplicarModalidad('0.05', 'Continuo')).toBe('0.06');
  });
});

describe('mesesHastaEvento (S-10: el incremento entra el día 1)', () => {
  it('un evento en el mes en curso no se proyecta', () => {
    expect(mesesHastaEvento('2026-10-16', '2026-10-31')).toBe(0);
  });

  it('cuenta meses calendario, no días', () => {
    expect(mesesHastaEvento('2026-10-31', '2026-11-01')).toBe(1);
    expect(mesesHastaEvento('2026-10-16', '2027-01-15')).toBe(3);
  });

  it('una fecha pasada da 0', () => {
    expect(mesesHastaEvento('2026-10-16', '2026-08-01')).toBe(0);
  });
});

describe('proyectarPrecio (RN-13)', () => {
  it('con 0% o 0 meses devuelve el precio actual', () => {
    expect(proyectarPrecio('150000', 0, 6)).toBe('150000.00');
    expect(proyectarPrecio('150000', '3.5', 0)).toBe('150000.00');
  });

  it('es compuesto', () => {
    // 100000 × 1.1 × 1.1 = 121000
    expect(proyectarPrecio('100000', 10, 2)).toBe('121000.00');
  });

  it('acepta porcentajes con decimales y redondea al centavo cada mes', () => {
    // 1000 × 1.025 = 1025 → × 1.025 = 1050.625 → 1050.63
    expect(proyectarPrecio('1000.00', '2.5', 2)).toBe('1050.63');
  });
});

describe('hoyEnZonaEventos (ADR 0010)', () => {
  it('a las 23 h de Córdoba sigue siendo el mismo día aunque en UTC ya sea el siguiente', () => {
    expect(hoyEnZonaEventos(new Date('2026-10-17T02:00:00.000Z'))).toBe('2026-10-16');
  });
});

describe('incremento por tramos (HU-34, RN-10 y RN-13)', () => {
  const tramos = [
    { desde: '2026-11-30', hasta: '2027-01-15', porcentaje: '3' },
    { desde: '2027-01-16', hasta: null, porcentaje: '2' },
  ];

  it('el porcentaje de un día es el del tramo que lo contiene; antes del primero, 0', () => {
    expect(porcentajeDelDia(tramos, '2027-01-15')).toBe('3');
    expect(porcentajeDelDia(tramos, '2027-01-16')).toBe('2');
    expect(porcentajeDelDia(tramos, '2030-06-01')).toBe('2');
    expect(porcentajeDelDia(tramos, '2026-11-01')).toBe('0');
  });

  it('cada mes usa el tramo vigente su día 1 (S-10)', () => {
    // Diciembre y enero entran con el 3% (el 1/1 todavía es del primer tramo); febrero y marzo, 2%.
    expect(porcentajesHastaEvento(tramos, '2026-11-30', '2027-03-20')).toEqual([
      '3',
      '3',
      '2',
      '2',
    ]);
  });

  it('un evento del mes en curso no se proyecta', () => {
    expect(porcentajesHastaEvento(tramos, '2026-11-30', '2026-11-30')).toEqual([]);
  });

  it('cruza el fin de año', () => {
    expect(
      porcentajesHastaEvento(
        [{ desde: '2026-01-01', hasta: null, porcentaje: '1' }],
        '2026-11-10',
        '2027-02-01',
      ),
    ).toEqual(['1', '1', '1']);
  });

  it('proyecta mes a mes, compuesto, con el porcentaje de cada mes', () => {
    // 1000 × 1,03 = 1030 → × 1,02 = 1050,60
    expect(proyectarPrecioPorMeses('1000', ['3', '2'])).toBe('1050.60');
    // Con el mismo porcentaje todos los meses es lo de siempre.
    expect(proyectarPrecioPorMeses('1000', ['3', '3'])).toBe(proyectarPrecio('1000', '3', 2));
  });

  it('el porcentaje propio de un servicio reemplaza al general en cada mes', () => {
    expect(porcentajesDelServicio(['3', '2'], '5')).toEqual(['5', '5']);
    expect(porcentajesDelServicio(['3', '2'], null)).toEqual(['3', '2']);
    expect(porcentajesDelServicio([], '5')).toEqual([]);
  });
});
