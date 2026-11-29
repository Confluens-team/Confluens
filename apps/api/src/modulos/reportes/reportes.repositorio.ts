import { prisma } from '../../lib/prisma.js';

// HU-21 del backlog. Separado del servicio para inyectar un fake en reportes.servicio.test.ts y
// mockear el módulo en reportes.rutas.test.ts, sin necesitar Postgres (mismo criterio que pagos).

/**
 * Los pagos vigentes (no anulados) con fecha entre `desde` y `hasta`, las dos incluidas, con lo que
 * el reporte necesita de su evento: tipo, cliente y los salones de todos sus días. `Pago.fecha` es
 * una fecha de calendario (@db.Date), así que se compara contra la medianoche UTC de cada día.
 */
export async function listarPagosDelPeriodo(desde: string, hasta: string) {
  return prisma.pago.findMany({
    where: {
      anuladoEn: null,
      fecha: { gte: new Date(`${desde}T00:00:00.000Z`), lte: new Date(`${hasta}T00:00:00.000Z`) },
    },
    select: {
      id: true,
      fecha: true,
      monto: true,
      medioPago: { select: { nombre: true } },
      evento: {
        select: {
          id: true,
          tipo: true,
          cliente: { select: { nombre: true, apellido: true } },
          salones: { select: { salon: { select: { id: true, nombre: true } } } },
        },
      },
    },
    orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
  });
}

export type PagoDelPeriodo = Awaited<ReturnType<typeof listarPagosDelPeriodo>>[number];

export type ReportesRepositorio = {
  listarPagosDelPeriodo: typeof listarPagosDelPeriodo;
};
