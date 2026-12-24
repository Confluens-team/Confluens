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
const tramosGuardados = vi.fn();

// $transaction corre el callback con el mismo cliente falso.
vi.mock('../lib/prisma.js', () => {
  const prisma: Record<string, unknown> = {
    incrementoAplicado: { findFirst: ultimoAplicado, createMany: anotarMeses },
    tramoIncremento: { findFirst: tramosGuardados },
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
  marcarPreciosDesactualizados: recalcular,
}));

const { aplicarIncrementoMensual, aumentosPendientes } =
  await import('./incremento-mensual.trabajo.js');

const decimal = (valor: string) => new Prisma.Decimal(valor);
// 1/12/2026 a las 0:30 de Córdoba (3:30 UTC).
const diaUno = new Date('2026-12-01T03:30:00.000Z');

describe('aumentosPendientes (RN-10, S-10)', () => {
  const desdeEl15 = [
    { desde: '2026-12-01', hasta: '2027-01-14', porcentaje: '3' },
    { desde: '2027-01-15', hasta: null, porcentaje: '10' },
  ];
  const fechas = (ultimo: string | null, guardados: string | null, hoy: string) =>
    aumentosPendientes(desdeEl15, ultimo, guardados, hoy).map(({ fecha }) => fecha);

  it('la primera vez aplica solo los del mes en curso', () => {
    expect(fechas(null, null, '2026-12-01')).toEqual(['2026-12-01']);
  });

  it('el 14 no sube nada y el 15, cuando empieza el tramo, sí', () => {
    expect(fechas('2027-01-01', '2026-12-23', '2027-01-14')).toEqual([]);
    expect(fechas('2027-01-01', '2026-12-23', '2027-01-15')).toEqual(['2027-01-15']);
    expect(fechas('2027-01-15', '2026-12-23', '2027-02-14')).toEqual([]);
  });

  it('si la API estuvo apagada, aplica cada uno que falta', () => {
    expect(fechas('2026-12-01', '2026-12-05', '2027-02-20')).toEqual([
      '2027-01-01',
      '2027-01-15',
      '2027-02-15',
    ]);
  });

  it('un tramo cargado con fecha pasada no sube para atrás; uno que empieza hoy sí', () => {
    expect(fechas('2027-01-01', '2027-01-20', '2027-01-20')).toEqual([]);
    expect(fechas('2027-01-01', '2027-01-15', '2027-01-15')).toEqual(['2027-01-15']);
  });
});

describe('aplicarIncrementoMensual (RN-10, S-10)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tramos.mockResolvedValue([
      { desde: '2026-01-01', hasta: '2026-12-31', porcentaje: '3.00' },
      { desde: '2027-01-01', hasta: null, porcentaje: '5.00' },
    ]);
    tramosGuardados.mockResolvedValue({ creadoEn: new Date('2026-10-01T12:00:00.000Z') });
    listarServicios.mockResolvedValue([]);
    listarSalones.mockResolvedValue([]);
  });

  it('no toca nada si el aumento ya se aplicó', async () => {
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

  it('si faltan varios meses, aplica cada uno con el porcentaje de su tramo', async () => {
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
