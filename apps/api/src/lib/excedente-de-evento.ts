import type { Prisma } from '../generated/prisma/client.js';

import { registrarAuditoria } from './auditoria.js';
import { repartirExcedente } from './base-de-cobro.js';

// Lo comparten los pagos y la modificación de un presupuesto. Las tres van siempre dentro de una
// transacción: por eso `tx` no tiene valor por defecto.

/**
 * Bloquea el evento hasta que la transacción termine y devuelve cómo está ahora. Con dos personas
 * trabajando sobre el mismo evento, un pago y un cambio de servicios se hacen uno después del otro.
 */
export async function bloquearEvento(eventoId: number, tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${eventoId} FOR UPDATE`;
  return tx.evento.findUniqueOrThrow({
    where: { id: eventoId },
    select: {
      estado: true,
      presupuestos: { select: { id: true, estado: true, total: true, requiereFactura: true } },
    },
  });
}

// HU-52: el excedente del evento es el de sus pagos vigentes; al anular un pago se va el suyo.
export async function sumarExcedente(eventoId: number, tx: Prisma.TransactionClient) {
  const resultado = await tx.pago.aggregate({
    where: { eventoId, anuladoEn: null },
    _sum: { excedente: true },
  });
  return resultado._sum.excedente;
}

// HU-52: aparta `monto` en los pagos vigentes, empezando por el más reciente.
export async function apartarExcedente(
  eventoId: number,
  monto: Prisma.Decimal,
  tx: Prisma.TransactionClient,
) {
  const pagos = await tx.pago.findMany({
    where: { eventoId, anuladoEn: null },
    orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
  });
  for (const { pago, excedente } of repartirExcedente(pagos, monto)) {
    const nuevo = await tx.pago.update({ where: { id: pago.id }, data: { excedente } });
    await registrarAuditoria(tx, { entidad: 'Pago', entidadId: pago.id, anterior: pago, nuevo });
  }
}
