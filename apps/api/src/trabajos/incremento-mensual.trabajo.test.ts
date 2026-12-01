import { Prisma } from '../generated/prisma/client.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ultimoAplicado = vi.fn();
const anotarMeses = vi.fn();
const listarServicios = vi.fn();
const actualizarServicio = vi.fn();
const listarSalones = vi.fn();
const actualizarSalon = vi.fn();
const createMany = vi.fn();
const recalcular = vi.fn();
const tramos = vi.fn();

// $transaction corre el callback con el mismo cliente falso.
vi.mock('../lib/prisma.js', () => {
  const prisma: Record<string, unknown> = {
    incrementoAplicado: { findFirst: ultimoAplicado, createMany: anotarMeses },
    servicio: { findMany: listarServicios, update: actualizarServicio },
    salon: { findMany: listarSalones, update: actualizarSalon },
    auditLog: { createMany },
  };
  prisma['$transaction'] = (ejecutar: (tx: unknown) => unknown) => ejecutar(prisma);
  return { prisma };
});
vi.mock('../modulos/presupuestos/presupuestos.repositorio.js', () => ({
  obtenerTramosIncremento: tramos,
}));
vi.mock('../modulos/presupuestos/presupuestos.servicio.js', () => ({
  recalcularEstimadosEnConsulta: recalcular,
}));

const { aplicarIncrementoMensual, mesesPendientes } =
  await import('./incremento-mensual.trabajo.js');

const decimal = (valor: string) => new Prisma.Decimal(valor);
// 1/12/2026 a las 0:30 de Córdoba (3:30 UTC).
const diaUno = new Date('2026-12-01T03:30:00.000Z');

describe('mesesPendientes (RN-10, S-10)', () => {
  it('la primera vez aplica solo el mes en curso', () => {
    expect(mesesPendientes(null, '2026-12-01')).toEqual(['2026-12-01']);
  });

  it('no aplica nada si el mes en curso ya está', () => {
    expect(mesesPendientes('2026-12-01', '2026-12-20')).toEqual([]);
  });

  it('si la API estuvo apagada, aplica cada mes que falta, también al pasar de año', () => {
    expect(mesesPendientes('2026-11-01', '2027-02-03')).toEqual([
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
    ]);
  });
});

describe('aplicarIncrementoMensual (RN-10, S-10)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tramos.mockResolvedValue([
      { desde: '2026-01-01', hasta: '2026-12-31', porcentaje: '3.00' },
      { desde: '2027-01-01', hasta: null, porcentaje: '5.00' },
    ]);
    listarServicios.mockResolvedValue([]);
    listarSalones.mockResolvedValue([]);
  });

  it('no toca nada si el mes ya se aplicó', async () => {
    ultimoAplicado.mockResolvedValue({ mes: new Date('2026-12-01T00:00:00.000Z') });

    expect(await aplicarIncrementoMensual(diaUno)).toEqual([]);
    expect(anotarMeses).not.toHaveBeenCalled();
    expect(actualizarServicio).not.toHaveBeenCalled();
    expect(recalcular).not.toHaveBeenCalled();
  });

  it('sube cada servicio con su porcentaje propio o el general, y los salones con el general', async () => {
    ultimoAplicado.mockResolvedValue({ mes: new Date('2026-11-01T00:00:00.000Z') });
    listarServicios.mockResolvedValue([
      { id: 1, precio: decimal('10000'), porcentajeIncremento: null },
      { id: 2, precio: decimal('51900'), porcentajeIncremento: decimal('10') },
    ]);
    listarSalones.mockResolvedValue([
      { id: 4, precioJornadaCompleta: decimal('200000'), precioMediaJornada: decimal('120000') },
    ]);

    expect(await aplicarIncrementoMensual(diaUno)).toEqual(['2026-12-01']);

    // Los tercerizados ni se leen.
    expect(listarServicios.mock.calls[0]![0].where).toEqual({
      tercerizado: false,
      precio: { not: null },
    });
    expect(anotarMeses).toHaveBeenCalledWith({
      data: [{ mes: new Date('2026-12-01T00:00:00.000Z') }],
    });
    expect(actualizarServicio).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { precio: '10300.00' },
    });
    expect(actualizarServicio).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { precio: '57090.00' },
    });
    expect(actualizarSalon).toHaveBeenCalledWith({
      where: { id: 4 },
      data: { precioJornadaCompleta: '206000.00', precioMediaJornada: '123600.00' },
    });
    // A nombre del Sistema, y después el recálculo de las consultas.
    const filas = createMany.mock.calls[0]![0].data;
    expect(filas).toHaveLength(3);
    expect(filas.every((fila: { usuarioId: unknown }) => fila.usuarioId === null)).toBe(true);
    expect(recalcular).toHaveBeenCalledOnce();
  });

  it('si faltan varios meses, aplica cada uno con el tramo de su día 1', async () => {
    ultimoAplicado.mockResolvedValue({ mes: new Date('2026-11-01T00:00:00.000Z') });
    listarServicios.mockResolvedValue([
      { id: 1, precio: decimal('10000'), porcentajeIncremento: null },
    ]);

    const meses = await aplicarIncrementoMensual(new Date('2027-01-10T15:00:00.000Z'));

    expect(meses).toEqual(['2026-12-01', '2027-01-01']);
    // Diciembre con 3 % y enero con 5 %: 10.000 → 10.300 → 10.815.
    expect(actualizarServicio).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { precio: '10815.00' },
    });
  });

  it('un precio que no cambia (porcentaje 0) no se actualiza ni se audita', async () => {
    ultimoAplicado.mockResolvedValue({ mes: new Date('2026-11-01T00:00:00.000Z') });
    tramos.mockResolvedValue([{ desde: '2026-01-01', hasta: null, porcentaje: '0.00' }]);
    listarServicios.mockResolvedValue([
      { id: 1, precio: decimal('10000'), porcentajeIncremento: null },
    ]);

    await aplicarIncrementoMensual(diaUno);

    expect(actualizarServicio).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
  });
});
