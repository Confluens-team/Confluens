import { describe, expect, it } from 'vitest';

import {
  aplicarModalidad,
  aumentosEntre,
  hoyEnZonaEventos,
  porcentajeDelDia,
  porcentajesDelServicio,
  porcentajesGenerales,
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

  // Los aumentos como «fecha porcentaje», para leerlos de un vistazo.
  const aumentos = (lista: typeof tramos, hoy: string, evento: string) =>
    aumentosEntre(lista, hoy, evento).map((a) => `${a.fecha} ${a.porcentaje}`);

  it('cada tramo sube el día que empieza y ese mismo día de cada mes (S-10)', () => {
    // Franco, 23/12/2026: 10% desde el 15/01.
    const desdeEl15 = [
      { desde: '2026-12-01', hasta: '2027-01-14', porcentaje: '0' },
      { desde: '2027-01-15', hasta: null, porcentaje: '10' },
    ];
    const precioEl = (evento: string) =>
      proyectarPrecioPorMeses(
        '100000',
        porcentajesGenerales(aumentosEntre(desdeEl15, '2026-12-23', evento)),
      );
    expect(precioEl('2027-01-14')).toBe('100000.00');
    expect(precioEl('2027-01-15')).toBe('110000.00');
    expect(precioEl('2027-02-14')).toBe('110000.00');
    expect(precioEl('2027-02-15')).toBe('121000.00');
  });

  it('un tramo que empieza el día 1 sube cada día 1', () => {
    const desdeEl1 = [{ desde: '2026-01-01', hasta: null, porcentaje: '1' }];
    expect(aumentos(desdeEl1, '2026-11-10', '2027-02-01')).toEqual([
      '2026-12-01 1',
      '2027-01-01 1',
      '2027-02-01 1',
    ]);
  });

  it('un tramo deja de subir cuando termina, aunque falte un día para el aumento', () => {
    const cortado = [
      { desde: '2027-01-10', hasta: '2027-02-09', porcentaje: '3' },
      { desde: '2027-02-10', hasta: null, porcentaje: '2' },
    ];
    expect(aumentos(cortado, '2026-12-23', '2027-03-10')).toEqual([
      '2027-01-10 3',
      '2027-02-10 2',
      '2027-03-10 2',
    ]);
  });

  it('si el mes no tiene ese día, sube el último, y después vuelve al suyo', () => {
    const desdeEl31 = [{ desde: '2027-01-31', hasta: null, porcentaje: '2' }];
    expect(aumentos(desdeEl31, '2027-01-01', '2027-04-30')).toEqual([
      '2027-01-31 2',
      '2027-02-28 2',
      '2027-03-31 2',
      '2027-04-30 2',
    ]);
  });

  it('el aumento de hoy ya está en el precio de lista: no se cuenta', () => {
    expect(aumentos(tramos, '2026-11-30', '2026-11-30')).toEqual([]);
    expect(aumentos(tramos, '2027-01-16', '2027-02-15')).toEqual([]);
  });

  it('partir el período en cualquier día no pierde ni repite aumentos', () => {
    const fin = '2027-04-20';
    const todos = aumentosEntre(tramos, '2026-11-29', fin);
    for (const corte of ['2026-11-30', '2027-01-15', '2027-01-16', '2027-01-17', '2027-02-16']) {
      expect([
        ...aumentosEntre(tramos, '2026-11-29', corte),
        ...aumentosEntre(tramos, corte, fin),
      ]).toEqual(todos);
    }
  });

  it('proyecta mes a mes, compuesto, con el porcentaje de cada mes', () => {
    // 1000 × 1,03 = 1030 → × 1,02 = 1050,60
    expect(proyectarPrecioPorMeses('1000', ['3', '2'])).toBe('1050.60');
    // Con el mismo porcentaje todos los meses es lo de siempre.
    expect(proyectarPrecioPorMeses('1000', ['3', '3'])).toBe(proyectarPrecio('1000', '3', 2));
  });

  it('el porcentaje propio de un servicio reemplaza al general, una sola vez por mes', () => {
    // En enero suben los dos tramos (el 1 y el 15); el servicio, solo una vez.
    const dosEnEnero = [
      { desde: '2026-12-01', hasta: '2027-01-14', porcentaje: '3' },
      { desde: '2027-01-15', hasta: null, porcentaje: '2' },
    ];
    const lista = aumentosEntre(dosEnEnero, '2026-12-23', '2027-02-20');
    expect(porcentajesDelServicio(lista, null)).toEqual(['3', '2', '2']);
    expect(porcentajesDelServicio(lista, '5')).toEqual(['5', '5']);
    // Pasado el del 1/01, el del 15/01 tampoco lo sube de nuevo.
    const despues = aumentosEntre(dosEnEnero, '2027-01-02', '2027-02-20');
    expect(porcentajesDelServicio(despues, '5')).toEqual(['5']);
    expect(porcentajesDelServicio([], '5')).toEqual([]);
  });
});
