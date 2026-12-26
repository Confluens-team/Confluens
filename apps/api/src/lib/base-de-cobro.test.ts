import { describe, expect, it } from 'vitest';

import { Prisma } from '../generated/prisma/client.js';
import { calcularExcedente, repartirExcedente } from './base-de-cobro.js';

const D = (valor: number) => new Prisma.Decimal(valor);
const excedente = (pagado: number, apartado: number, base: number) =>
  calcularExcedente(D(pagado), D(apartado), D(base)).toNumber();

describe('calcularExcedente (HU-52)', () => {
  it('es lo pagado por encima del total', () => {
    expect(excedente(300, 0, 100)).toBe(200);
  });

  it('no baja cuando el total vuelve a subir: lo agregado se paga completo', () => {
    expect(excedente(300, 200, 250)).toBe(200);
  });

  it('crece si el total vuelve a bajar más', () => {
    expect(excedente(300, 200, 50)).toBe(250);
  });

  it('es cero si no se pagó de más', () => {
    expect(excedente(50, 0, 100)).toBe(0);
  });
});

describe('repartirExcedente (HU-52)', () => {
  const pago = (monto: number, apartado = 0) => ({ monto: D(monto), excedente: D(apartado) });
  const reparto = (pagos: ReturnType<typeof pago>[], monto: number) =>
    repartirExcedente(pagos, D(monto)).map((c) => [
      c.pago.monto.toNumber(),
      c.excedente.toNumber(),
    ]);

  // La lista viene del pago más reciente al más viejo.
  it('lo deja en el pago más reciente', () => {
    expect(reparto([pago(80), pago(20)], 50)).toEqual([[80, 50]]);
  });

  it('sigue con el anterior si el más reciente no alcanza', () => {
    expect(reparto([pago(30), pago(70)], 50)).toEqual([
      [30, 30],
      [70, 20],
    ]);
  });

  it('suma a lo ya apartado sin pasar el monto del pago', () => {
    expect(reparto([pago(80, 70), pago(20)], 15)).toEqual([
      [80, 80],
      [20, 5],
    ]);
  });
});
