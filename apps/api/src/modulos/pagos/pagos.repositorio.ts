import { Prisma } from '../../generated/prisma/client.js';
import { enTransaccion, registrarAuditoria } from '../../lib/auditoria.js';
import { prisma } from '../../lib/prisma.js';

// Capa de acceso a datos del módulo. Cada función acepta un `tx` opcional (default: el cliente
// global) para poder correr dentro de una transacción, y para que los tests puedan mockear el
// módulo entero sin simular una transacción real (mismo criterio que eventos y presupuestos).
//
// Lo que ya existía en eventos.repositorio.ts se re-exporta en vez de duplicarse: así el servicio
// de pagos depende de un solo módulo y los tests mockean uno solo.
export {
  buscarChoquesPorDia,
  buscarDetallado,
  buscarSolapamiento,
} from '../eventos/eventos.repositorio.js';

// Solo para el `typeof` de PagosRepositorio; el re-export de arriba es el que las expone.
import type {
  buscarChoquesPorDia,
  buscarDetallado,
  buscarSolapamiento,
} from '../eventos/eventos.repositorio.js';

// Lo que acompaña a cada pago en las respuestas: el medio y, si está anulado, quién lo anuló (HU-35).
const INCLUIR_EN_PAGO = {
  medioPago: true,
  anuladoPor: { select: { id: true, email: true } },
} as const;

// El historial completo, con los pagos anulados: siguen en la cuenta, marcados (HU-35).
export async function listarDeEvento(eventoId: number, tx: Prisma.TransactionClient = prisma) {
  return tx.pago.findMany({
    where: { eventoId },
    orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
    include: INCLUIR_EN_PAGO,
  });
}

// Suma de lo entregado hasta ahora, sin los pagos anulados (HU-35). Devuelve null si el evento no
// tiene ningún pago vigente, por eso el servicio lo normaliza a 0. Se consulta dentro de la
// transacción al registrar o anular un pago, para que el acumulado con el que se decide el estado
// no quede desactualizado.
export async function sumarPagos(eventoId: number, tx: Prisma.TransactionClient = prisma) {
  const resultado = await tx.pago.aggregate({
    where: { eventoId, anuladoEn: null },
    _sum: { monto: true },
  });
  return resultado._sum.monto;
}

export async function buscarPago(id: number, tx: Prisma.TransactionClient = prisma) {
  return tx.pago.findUnique({ where: { id }, include: INCLUIR_EN_PAGO });
}

/**
 * HU-35: marca el pago como anulado, con la fecha y el usuario. Solo si todavía está vigente: con dos
 * anulaciones simultáneas del mismo pago, la segunda no encuentra nada que actualizar y devuelve 0,
 * así el servicio la rechaza en vez de pisar quién y cuándo lo anuló.
 */
export async function anular(
  datos: { pagoId: number; usuarioId: number },
  tx: Prisma.TransactionClient = prisma,
) {
  return enTransaccion(tx, async (t) => {
    const anuladoEn = new Date();
    const resultado = await t.pago.updateMany({
      where: { id: datos.pagoId, anuladoEn: null },
      data: { anuladoEn, anuladoPorId: datos.usuarioId },
    });
    if (resultado.count > 0) {
      await registrarAuditoria(t, {
        usuarioId: datos.usuarioId,
        entidad: 'Pago',
        entidadId: datos.pagoId,
        anterior: { anuladoEn: null, anuladoPorId: null },
        nuevo: { anuladoEn, anuladoPorId: datos.usuarioId },
      });
    }
    return resultado.count;
  });
}

export async function buscarMedioPagoActivo(id: number, tx: Prisma.TransactionClient = prisma) {
  return tx.medioPago.findFirst({ where: { id, activo: true } });
}

export async function listarMediosPagoActivos(tx: Prisma.TransactionClient = prisma) {
  return tx.medioPago.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
}

// HU-20: el listado completo, activos y dados de baja, en orden alfabético.
export async function listarTodosLosMediosPago(tx: Prisma.TransactionClient = prisma) {
  return tx.medioPago.findMany({ orderBy: { nombre: 'asc' } });
}

// HU-19: el nombre es único sin distinguir mayúsculas. El índice de la base es exacto, así que
// antes de crear se busca así, activo o no: un medio dado de baja también ocupa el nombre.
export async function buscarMedioPagoPorNombre(
  nombre: string,
  tx: Prisma.TransactionClient = prisma,
) {
  return tx.medioPago.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' } } });
}

// Desde HU-53 todo medio vale en todos los cobros. Las marcas de factura ya no se usan, pero se
// cargan en los dos casos para que la base no diga lo contrario.
export async function crearMedioPago(
  datos: { nombre: string },
  tx: Prisma.TransactionClient = prisma,
) {
  return enTransaccion(tx, async (t) => {
    const medio = await t.medioPago.create({
      data: { ...datos, conFactura: true, sinFactura: true },
    });
    await registrarAuditoria(t, {
      entidad: 'MedioPago',
      entidadId: medio.id,
      anterior: null,
      nuevo: medio,
    });
    return medio;
  });
}

// HU-33 del Sprint 4: el medio a modificar puede estar activo o dado de baja.
export async function buscarMedioPagoPorId(id: number, tx: Prisma.TransactionClient = prisma) {
  return tx.medioPago.findUnique({ where: { id } });
}

// HU-39 del backlog: baja lógica o reactivación, auditada en la misma transacción. La baja es un
// cambio sensible (REGLAS_SENSIBLES de shared, campo `activo`). Los pagos ya registrados siguen
// apuntando al medio: solo deja de ofrecerse y de aceptarse en los cobros nuevos.
export async function cambiarEstadoMedioPago(
  id: number,
  activo: boolean,
  tx: Prisma.TransactionClient = prisma,
) {
  return enTransaccion(tx, async (t) => {
    const anterior = await t.medioPago.findUniqueOrThrow({ where: { id } });
    const medio = await t.medioPago.update({ where: { id }, data: { activo } });
    await registrarAuditoria(t, { entidad: 'MedioPago', entidadId: id, anterior, nuevo: medio });
    return medio;
  });
}

// Los pagos ya registrados referencian el medio por id: siguen apuntando a él y muestran el nombre
// nuevo. Desde HU-53 solo se modifica el nombre.
export async function modificarMedioPago(
  id: number,
  datos: { nombre: string },
  tx: Prisma.TransactionClient = prisma,
) {
  return enTransaccion(tx, async (t) => {
    const anterior = await t.medioPago.findUniqueOrThrow({ where: { id } });
    const medio = await t.medioPago.update({ where: { id }, data: datos });
    await registrarAuditoria(t, { entidad: 'MedioPago', entidadId: id, anterior, nuevo: medio });
    return medio;
  });
}

export async function crear(
  datos: {
    eventoId: number;
    fecha: Date;
    monto: Prisma.Decimal;
    medioPagoId: number;
    observacion?: string;
  },
  tx: Prisma.TransactionClient = prisma,
) {
  return enTransaccion(tx, async (t) => {
    const pago = await t.pago.create({ data: datos, include: INCLUIR_EN_PAGO });
    await registrarAuditoria(t, {
      entidad: 'Pago',
      entidadId: pago.id,
      anterior: null,
      nuevo: {
        eventoId: pago.eventoId,
        fecha: pago.fecha,
        monto: pago.monto,
        medioPagoId: pago.medioPagoId,
        observacion: pago.observacion,
      },
    });
    return pago;
  });
}

// Cambia el estado de un evento y lo audita (HU-25 del backlog).
async function actualizarEvento(
  id: number,
  data: Prisma.EventoUpdateInput,
  tx: Prisma.TransactionClient,
) {
  return enTransaccion(tx, async (t) => {
    const anterior = await t.evento.findUniqueOrThrow({ where: { id } });
    const evento = await t.evento.update({ where: { id }, data });
    await registrarAuditoria(t, { entidad: 'Evento', entidadId: id, anterior, nuevo: evento });
    return evento;
  });
}

/**
 * HU-13 completa, en una sola escritura: el presupuesto pasa a `Confirmado` (sus precios quedan
 * congelados) y el evento a `Reservado`, que es lo que ocupa el salón.
 *
 * `senaRegistradaEn` guarda el instante exacto en que el acumulado cruzó el 20%. Es la columna que
 * el Sprint 1 escribía a mano desde «Registrar seña cobrada»; ahora la escribe el pago.
 */
export async function confirmarPresupuestoYReservar(
  datos: { eventoId: number; presupuestoId: number },
  tx: Prisma.TransactionClient = prisma,
) {
  return enTransaccion(tx, async (t) => {
    const anterior = await t.presupuesto.findUniqueOrThrow({ where: { id: datos.presupuestoId } });
    const presupuesto = await t.presupuesto.update({
      where: { id: datos.presupuestoId },
      data: { estado: 'Confirmado' },
    });
    await registrarAuditoria(t, {
      entidad: 'Presupuesto',
      entidadId: datos.presupuestoId,
      anterior,
      nuevo: presupuesto,
    });
    return actualizarEvento(
      datos.eventoId,
      { estado: 'Reservado', senaRegistradaEn: new Date() },
      t,
    );
  });
}

export async function marcarCobrado(eventoId: number, tx: Prisma.TransactionClient = prisma) {
  return actualizarEvento(eventoId, { estado: 'Cobrado' }, tx);
}

// HU-35: un Cobrado al que una anulación deja por debajo del total vuelve a Reservado hasta cobrar la
// diferencia. El salón sigue tomado: los dos estados bloquean la franja (RN-12).
export async function volverAReservado(eventoId: number, tx: Prisma.TransactionClient = prisma) {
  return actualizarEvento(eventoId, { estado: 'Reservado' }, tx);
}

// HU-52: una anulación descuenta del excedente apartado, sin dejarlo negativo. Devuelve el que queda.
export async function reducirExcedente(
  eventoId: number,
  monto: Prisma.Decimal,
  tx: Prisma.TransactionClient = prisma,
) {
  return enTransaccion(tx, async (t) => {
    // Bloquea el evento: dos anulaciones a la vez no pueden partir del mismo excedente.
    await t.$queryRaw`SELECT id FROM "Evento" WHERE id = ${eventoId} FOR UPDATE`;
    const { excedente } = await t.evento.findUniqueOrThrow({ where: { id: eventoId } });
    const queda = Prisma.Decimal.max(excedente.minus(monto), 0);
    await actualizarEvento(eventoId, { excedente: queda }, t);
    return queda;
  });
}

// HU-13 C6: los eventos que siguen EnConsulta y pisan la franja que este evento acaba de tomar.
// No se cancelan ni se tocan (dominio.md:30, Cancelado es siempre manual): se informan para que el
// Responsable de Eventos los gestione. Es una consulta, no un campo nuevo (sprint-02.md:116).
// RN-12: las consultas EnConsulta que comparten algún salón y se superponen quedan "en
// conflicto". Con varios salones por evento (ADR 0011) alcanza con compartir uno.
export async function buscarConsultasSuperpuestas(
  datos: { salonIds: number[]; inicio: Date; fin: Date; excluirEventoId: number },
  tx: Prisma.TransactionClient = prisma,
) {
  // HU-50: igual que buscarSolapamiento, contra el horario de cada día (el renglón del salón de ese
  // día) y no contra el resumen del evento.
  return tx.evento.findMany({
    where: {
      id: { not: datos.excluirEventoId },
      estado: 'EnConsulta',
      salones: {
        some: {
          salonId: { in: datos.salonIds },
          inicio: { lt: datos.fin },
          fin: { gt: datos.inicio },
        },
      },
    },
    orderBy: { inicio: 'asc' },
    select: {
      id: true,
      inicio: true,
      fin: true,
      cliente: { select: { id: true, nombre: true, apellido: true } },
    },
  });
}

export async function crearEnTransaccion<T>(
  ejecutar: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  // 60 s en vez de los 5 de Prisma: reservar un evento de varios días controla el choque de cada día
  // y contra Neon cada consulta cuesta. El máximo son 32 días.
  return prisma.$transaction((tx) => ejecutar(tx), { timeout: 60_000 });
}

export type PagosRepositorio = {
  buscarDetallado: typeof buscarDetallado;
  buscarSolapamiento: typeof buscarSolapamiento;
  buscarChoquesPorDia: typeof buscarChoquesPorDia;
  listarDeEvento: typeof listarDeEvento;
  sumarPagos: typeof sumarPagos;
  buscarPago: typeof buscarPago;
  anular: typeof anular;
  buscarMedioPagoActivo: typeof buscarMedioPagoActivo;
  listarMediosPagoActivos: typeof listarMediosPagoActivos;
  listarTodosLosMediosPago: typeof listarTodosLosMediosPago;
  buscarMedioPagoPorNombre: typeof buscarMedioPagoPorNombre;
  crearMedioPago: typeof crearMedioPago;
  buscarMedioPagoPorId: typeof buscarMedioPagoPorId;
  modificarMedioPago: typeof modificarMedioPago;
  cambiarEstadoMedioPago: typeof cambiarEstadoMedioPago;
  crear: typeof crear;
  confirmarPresupuestoYReservar: typeof confirmarPresupuestoYReservar;
  marcarCobrado: typeof marcarCobrado;
  volverAReservado: typeof volverAReservado;
  reducirExcedente: typeof reducirExcedente;
  buscarConsultasSuperpuestas: typeof buscarConsultasSuperpuestas;
  crearEnTransaccion: typeof crearEnTransaccion;
};
