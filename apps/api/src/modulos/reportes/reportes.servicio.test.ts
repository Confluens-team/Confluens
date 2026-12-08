import { describe, expect, it, vi } from 'vitest';

import { Decimal } from '../../generated/prisma/internal/prismaNamespace.js';
import type { PagoDelPeriodo, ReportesRepositorio } from './reportes.repositorio.js';
import {
  armarReporte,
  exportarReporteIngresos,
  generarReporteIngresos,
} from './reportes.servicio.js';

// HU-21 del backlog. armarReporte es pura: recibe los pagos vigentes del período, como los devuelve
// el repositorio (que ya deja afuera los anulados y los de fuera del período).

const periodo = { desde: '2026-11-01', hasta: '2026-11-30' };

const PUCARA = { id: 2, nombre: 'Salón Pucará' };
const IGUAZU = { id: 3, nombre: 'Salón Iguazú' };
const AUDITORIO = { id: 1, nombre: 'Auditorio' };

function pago(
  id: number,
  monto: string,
  {
    fecha = '2026-11-10',
    tipo = 'Corporativo' as 'Corporativo' | 'Social',
    salones = [PUCARA],
    eventoId = 10,
    cliente = { nombre: 'Agustina', apellido: 'Herrera' as string | null },
    medio = 'Efectivo',
  } = {},
): PagoDelPeriodo {
  return {
    id,
    fecha: new Date(`${fecha}T00:00:00.000Z`),
    monto: new Decimal(monto),
    medioPago: { nombre: medio },
    evento: { id: eventoId, tipo, cliente, salones: salones.map((salon) => ({ salon })) },
  };
}

describe('reportes.servicio: armarReporte (HU-21 del backlog)', () => {
  it('suma el total cobrado y cuenta los pagos del período', () => {
    const reporte = armarReporte(periodo, [pago(1, '30000'), pago(2, '112200.50')]);

    expect(reporte).toMatchObject({ ...periodo, total: '142200.50', cantidadPagos: 2 });
  });

  it('suma con decimales exactos, sin errores de coma flotante', () => {
    const reporte = armarReporte(periodo, [pago(1, '0.10'), pago(2, '0.20')]);

    expect(reporte.total).toBe('0.30');
  });

  it('sin pagos devuelve todo en cero, con los dos tipos de evento y sin salones', () => {
    const reporte = armarReporte(periodo, []);

    expect(reporte.total).toBe('0.00');
    expect(reporte.cantidadPagos).toBe(0);
    expect(reporte.porTipo).toEqual([
      { tipo: 'Corporativo', total: '0.00', cantidadPagos: 0 },
      { tipo: 'Social', total: '0.00', cantidadPagos: 0 },
    ]);
    expect(reporte.porSalon).toEqual([]);
    expect(reporte.pagos).toEqual([]);
  });

  it('agrupa por tipo de evento', () => {
    const reporte = armarReporte(periodo, [
      pago(1, '1000', { tipo: 'Corporativo' }),
      pago(2, '500', { tipo: 'Social', eventoId: 11 }),
      pago(3, '250', { tipo: 'Social', eventoId: 12 }),
    ]);

    expect(reporte.porTipo).toEqual([
      { tipo: 'Corporativo', total: '1000.00', cantidadPagos: 1 },
      { tipo: 'Social', total: '750.00', cantidadPagos: 2 },
    ]);
  });

  it('un pago de un evento con varios salones suma entero en cada uno (la suma supera el total)', () => {
    const reporte = armarReporte(periodo, [
      pago(1, '1000', { salones: [PUCARA, IGUAZU] }),
      pago(2, '300', { salones: [IGUAZU], eventoId: 11 }),
    ]);

    expect(reporte.total).toBe('1300.00');
    expect(reporte.porSalon).toEqual([
      { salonId: IGUAZU.id, salon: IGUAZU.nombre, total: '1300.00', cantidadPagos: 2 },
      { salonId: PUCARA.id, salon: PUCARA.nombre, total: '1000.00', cantidadPagos: 1 },
    ]);
  });

  it('un salón que el evento usa en varios días cuenta una sola vez por pago', () => {
    // Evento de tres días: Pucará el primero y el tercero, Auditorio el segundo.
    const reporte = armarReporte(periodo, [
      pago(1, '900', { salones: [PUCARA, AUDITORIO, PUCARA] }),
    ]);

    expect(reporte.porSalon).toEqual([
      { salonId: AUDITORIO.id, salon: AUDITORIO.nombre, total: '900.00', cantidadPagos: 1 },
      { salonId: PUCARA.id, salon: PUCARA.nombre, total: '900.00', cantidadPagos: 1 },
    ]);
    expect(reporte.pagos[0]!.salones).toEqual([PUCARA.nombre, AUDITORIO.nombre]);
  });

  it('un evento sin salón va a «Sin salón», siempre al final', () => {
    const reporte = armarReporte(periodo, [
      pago(1, '5000', { tipo: 'Social', salones: [] }),
      pago(2, '100', { salones: [PUCARA], eventoId: 11 }),
    ]);

    expect(reporte.porSalon.map((s) => [s.salonId, s.salon, s.total])).toEqual([
      [PUCARA.id, PUCARA.nombre, '100.00'],
      [null, 'Sin salón', '5000.00'],
    ]);
  });

  it('a igual total, los salones se ordenan por nombre', () => {
    const reporte = armarReporte(periodo, [pago(1, '100', { salones: [PUCARA, IGUAZU] })]);

    expect(reporte.porSalon.map((s) => s.salon)).toEqual(['Salón Iguazú', 'Salón Pucará']);
  });

  it('el detalle trae cada pago con su fecha, cliente, tipo, salones y medio', () => {
    const reporte = armarReporte(periodo, [
      pago(7, '1500', {
        fecha: '2026-11-03',
        eventoId: 52,
        cliente: { nombre: 'Constructora Medina SRL', apellido: null },
        medio: 'Transferencia',
      }),
    ]);

    expect(reporte.pagos).toEqual([
      {
        id: 7,
        fecha: '2026-11-03',
        monto: '1500.00',
        medioPago: 'Transferencia',
        eventoId: 52,
        cliente: 'Constructora Medina SRL',
        tipoEvento: 'Corporativo',
        salones: ['Salón Pucará'],
      },
    ]);
  });
});

describe('reportes.servicio: generarReporteIngresos', () => {
  it('le pide al repositorio los pagos del período con las dos fechas', async () => {
    const repo: ReportesRepositorio = { listarPagosDelPeriodo: vi.fn(async () => [pago(1, '10')]) };

    const reporte = await generarReporteIngresos(periodo, repo);

    expect(repo.listarPagosDelPeriodo).toHaveBeenCalledWith('2026-11-01', '2026-11-30');
    expect(reporte.total).toBe('10.00');
  });
});

describe('reportes.servicio: exportarReporteIngresos', () => {
  it('arma una tabla con un renglón por pago y el monto como número', async () => {
    const repo: ReportesRepositorio = {
      listarPagosDelPeriodo: async () => [
        pago(1, '1000', {
          cliente: { nombre: 'Medina, Hnos.', apellido: null },
          salones: [PUCARA, IGUAZU],
        }),
        pago(2, '250.5', { tipo: 'Social', salones: [], eventoId: 11, medio: 'Débito' }),
      ],
    };

    const tabla = await exportarReporteIngresos(periodo, repo);

    expect(tabla.columnas.map((columna) => columna.titulo)).toEqual([
      'Fecha',
      'Evento',
      'Cliente',
      'Tipo',
      'Salones',
      'Medio de pago',
      'Monto',
    ]);
    const formatoPesos = '"$" #,##0.00';
    expect(tabla.filas).toEqual([
      [
        '10/11/2026',
        10,
        'Medina, Hnos.',
        'Corporativo',
        'Salón Pucará / Salón Iguazú',
        'Efectivo',
        { value: 1000, format: formatoPesos },
      ],
      [
        '10/11/2026',
        11,
        'Agustina Herrera',
        'Social',
        'Sin salón',
        'Débito',
        { value: 250.5, format: formatoPesos },
      ],
    ]);
  });
});
