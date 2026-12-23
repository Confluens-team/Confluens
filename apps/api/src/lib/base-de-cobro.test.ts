import { describe, expect, it } from 'vitest';

import { Prisma } from '../generated/prisma/client.js';
import { calcularExcedente } from './base-de-cobro.js';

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
