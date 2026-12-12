import type { ActualizarConfiguracionPrecios } from '@confluens/shared';

import type { Prisma } from '../../generated/prisma/client.js';
import { registrarAuditoria } from '../../lib/auditoria.js';
import { prisma } from '../../lib/prisma.js';

// RN-10 / RN-13 (HU-34): el porcentaje general de incremento, en tramos consecutivos.

export async function obtenerTramos(tx: Prisma.TransactionClient = prisma) {
  return tx.tramoIncremento.findMany({ orderBy: { desde: 'asc' } });
}

const comoFecha = (fecha: string) => new Date(`${fecha}T00:00:00.000Z`);

// Lo que se audita de los tramos: lo que se lee en la pantalla.
const resumenDeTramos = (
  tramos: { desde: Date; hasta: Date | null; porcentaje: Prisma.Decimal | string }[],
) =>
  tramos.map((tramo) => ({
    desde: tramo.desde.toISOString().slice(0, 10),
    hasta: tramo.hasta?.toISOString().slice(0, 10) ?? null,
    porcentaje: String(tramo.porcentaje),
  }));

// Reemplaza la lista entera de tramos: se borran y se crean de nuevo, en la transacción que también
// recalcula los presupuestos (HU-54). Así nunca quedan dos tramos que se pisen a medio guardar (la
// migración lo prohíbe con un EXCLUDE). El cambio queda en la auditoría como uno solo, con la lista
// de antes y la de después (HU-25 del backlog).
export async function reemplazarTramos(
  tramos: ActualizarConfiguracionPrecios['tramos'],
  tx: Prisma.TransactionClient = prisma,
) {
  const anteriores = await obtenerTramos(tx);
  await tx.tramoIncremento.deleteMany({});
  await tx.tramoIncremento.createMany({
    data: tramos.map((tramo) => ({
      desde: comoFecha(tramo.desde),
      hasta: tramo.hasta === null ? null : comoFecha(tramo.hasta),
      porcentaje: tramo.porcentaje,
    })),
  });
  const nuevos = await obtenerTramos(tx);
  // Como antes del cambio a tramos: el incremento general es «ConfiguracionPrecios», un cambio
  // sensible para la auditoría de Gerencia (HU-25 del backlog).
  await registrarAuditoria(tx, {
    entidad: 'ConfiguracionPrecios',
    entidadId: 1,
    anterior: { tramos: resumenDeTramos(anteriores) },
    nuevo: { tramos: resumenDeTramos(nuevos) },
  });
  return nuevos;
}

// RN-10: los servicios con porcentaje propio que pasan a usar el general. Cada uno queda en la
// auditoría como un cambio de su porcentaje. Devuelve cuántos cambió.
export async function pasarServiciosAlGeneral(
  servicioIds: number[],
  tx: Prisma.TransactionClient = prisma,
): Promise<number> {
  if (servicioIds.length === 0) return 0;
  const servicios = await tx.servicio.findMany({
    where: { id: { in: servicioIds }, porcentajeIncremento: { not: null } },
  });
  for (const servicio of servicios) {
    await tx.servicio.update({
      where: { id: servicio.id },
      data: { porcentajeIncremento: null },
    });
    await registrarAuditoria(tx, {
      entidad: 'Servicio',
      entidadId: servicio.id,
      anterior: { porcentajeIncremento: servicio.porcentajeIncremento },
      nuevo: { porcentajeIncremento: null },
    });
  }
  return servicios.length;
}

// La última vez que se guardaron los tramos: todos se crean juntos.
export async function ultimaActualizacion(tx: Prisma.TransactionClient = prisma) {
  const ultimo = await tx.tramoIncremento.findFirst({ orderBy: { creadoEn: 'desc' } });
  return ultimo?.creadoEn ?? null;
}

export async function enTransaccion<T>(
  ejecutar: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  // 30 s en vez de los 5 de Prisma: el cambio de porcentaje recalcula en la misma transacción todos
  // los presupuestos Estimado de eventos EnConsulta (HU-54), y contra Neon cada consulta cuesta.
  return prisma.$transaction((tx) => ejecutar(tx), { timeout: 30_000 });
}

export type ConfiguracionPreciosRepositorio = {
  obtenerTramos: typeof obtenerTramos;
  reemplazarTramos: typeof reemplazarTramos;
  pasarServiciosAlGeneral: typeof pasarServiciosAlGeneral;
  ultimaActualizacion: typeof ultimaActualizacion;
  enTransaccion: typeof enTransaccion;
};
