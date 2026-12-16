import type {
  AltaClientePorPersonal,
  FiltrosHistorialCliente,
  ModificarCliente,
} from '@confluens/shared';

import { registrarAuditoria } from '../../lib/auditoria.js';
import { prisma } from '../../lib/prisma.js';

// Capa de acceso a datos del módulo. Separada del servicio para poder mockearla en
// clientes.rutas.test.ts sin Postgres (ADR 0003), igual que el resto de los módulos.

const CON_RESUMEN = {
  etiqueta: { select: { id: true, nombre: true } },
  _count: { select: { eventos: true, solicitudes: true } },
} as const;

const contiene = (palabra: string) => ({ contains: palabra, mode: 'insensitive' as const });

// HU-16: cada palabra de la búsqueda tiene que aparecer en algún dato del cliente, así «Ana Ruiz»
// encuentra a quien tiene nombre y apellido separados y «empresa1» a todos los de esa etiqueta.
// _count trae eventos y solicitudes en la misma consulta, sin pedir el historial de cada cliente.
// El orden alfabético lo arma el servicio: Prisma no ordena por «apellido o, si no tiene, nombre».
export async function listarConResumen(busqueda?: string) {
  const palabras = busqueda?.split(/\s+/).filter(Boolean) ?? [];
  return prisma.cliente.findMany({
    where: {
      AND: palabras.map((palabra) => ({
        OR: [
          { nombre: contiene(palabra) },
          { apellido: contiene(palabra) },
          { correo: contiene(palabra) },
          { telefono: contiene(palabra) },
          { etiqueta: { nombre: contiene(palabra) } },
        ],
      })),
    },
    include: CON_RESUMEN,
  });
}

// La ficha del cliente (HU-16 C4): el mismo shape que una fila del listado.
export async function buscarConResumen(id: number) {
  return prisma.cliente.findUnique({ where: { id }, include: CON_RESUMEN });
}

// HU-18: los eventos del cliente en cualquier estado, del más reciente al más antiguo por fecha
// (el id desempata los del mismo día). `desde` y `hasta` acotan la fecha del evento, inclusive.
// Cada evento tiene un solo presupuesto (PO, 06/10/2026); se toma el último por las dudas.
export async function listarEventosDeCliente(
  clienteId: number,
  { estado, desde, hasta }: FiltrosHistorialCliente,
) {
  return prisma.evento.findMany({
    where: {
      clienteId,
      estado: estado ? { in: estado } : undefined,
      // HU-50: un evento de varios días entra si alguno de sus días cae en el rango.
      fecha: { lte: hasta ? new Date(hasta) : undefined },
      fechaFin: { gte: desde ? new Date(desde) : undefined },
    },
    orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
      fecha: true,
      fechaFin: true,
      inicio: true,
      fin: true,
      estado: true,
      tipo: true,
      tipoSocial: true,
      tipoSocialDetalle: true,
      cantidadPersonas: true,
      // HU-50: el salón se reserva por día, así que uno que se usa varios días tiene varias filas.
      salones: {
        select: { salon: { select: { id: true, nombre: true } } },
        distinct: ['salonId'],
        orderBy: { salonId: 'asc' },
      },
      presupuestos: { orderBy: { creadoEn: 'desc' }, take: 1, select: { id: true, total: true } },
    },
  });
}

// HU-18 C5: cuántos eventos tiene el cliente en cada estado, sin filtros.
export async function contarEventosPorEstado(clienteId: number) {
  return prisma.evento.groupBy({ by: ['estado'], where: { clienteId }, _count: { _all: true } });
}

export async function existeCliente(id: number) {
  return (await prisma.cliente.count({ where: { id } })) > 0;
}

export async function existeEtiqueta(id: number) {
  return (await prisma.etiqueta.count({ where: { id } })) > 0;
}

// Devuelve el cliente con el mismo shape que el listado, para que la web lo reemplace en su lugar.
export async function asignarEtiqueta(clienteId: number, etiquetaId: number | null) {
  return prisma.$transaction(async (tx) => {
    const anterior = await tx.cliente.findUniqueOrThrow({ where: { id: clienteId } });
    const cliente = await tx.cliente.update({
      where: { id: clienteId },
      data: { etiquetaId },
      include: CON_RESUMEN,
    });
    await registrarAuditoria(tx, {
      entidad: 'Cliente',
      entidadId: clienteId,
      anterior,
      nuevo: cliente,
    });
    return cliente;
  });
}

// HU-17: el correo no tiene índice único (el personal puede cargar fichas a mano), así que la
// unicidad se chequea acá. Sin distinguir mayúsculas: hay fichas viejas con el correo como se tipeó.
export async function existeOtroClienteConCorreo(correo: string, excluirId: number) {
  return (
    (await prisma.cliente.count({
      where: { correo: { equals: correo, mode: 'insensitive' }, id: { not: excluirId } },
    })) > 0
  );
}

// Alta de un cliente desde Clientes: el mismo control de correo repetido que HU-17, sin excluir a nadie.
export async function existeClienteConCorreo(correo: string) {
  return (
    (await prisma.cliente.count({ where: { correo: { equals: correo, mode: 'insensitive' } } })) > 0
  );
}

// Alta de un cliente por el personal: nace sin cuenta (dominio.md, «Alta de clientes por el
// personal»). Devuelve el mismo shape que el listado, para que la web lo muestre en su lugar.
export async function crearCliente(datos: AltaClientePorPersonal) {
  return prisma.$transaction(async (tx) => {
    const cliente = await tx.cliente.create({
      data: {
        nombre: datos.nombre,
        apellido: datos.apellido ?? null,
        telefono: datos.telefono,
        correo: datos.correo,
      },
      include: CON_RESUMEN,
    });
    await registrarAuditoria(tx, {
      entidad: 'Cliente',
      entidadId: cliente.id,
      anterior: null,
      nuevo: cliente,
    });
    return cliente;
  });
}

// HU-17: actualiza solo los datos de contacto. Los eventos, presupuestos y pagos cuelgan del id de
// la ficha, así que el historial no se toca. Devuelve el mismo shape que el listado.
export async function modificarDatos(clienteId: number, datos: ModificarCliente) {
  return prisma.$transaction(async (tx) => {
    const anterior = await tx.cliente.findUniqueOrThrow({ where: { id: clienteId } });
    const cliente = await tx.cliente.update({
      where: { id: clienteId },
      data: {
        nombre: datos.nombre,
        apellido: datos.apellido ?? null,
        telefono: datos.telefono,
        correo: datos.correo,
        // ADR 0015: un celular nuevo hay que volver a verificarlo. El mismo número no se toca.
        ...(datos.telefono !== anterior.telefono && { celularVerificadoEn: null }),
      },
      include: CON_RESUMEN,
    });
    await registrarAuditoria(tx, {
      entidad: 'Cliente',
      entidadId: clienteId,
      anterior,
      nuevo: cliente,
    });
    return cliente;
  });
}

// TEMPORAL, para practicar la presentación de la tesis (Franco, 14/12/2026): se quita después.
// Borra la cuenta de práctica entera, en el orden que piden las claves foráneas: pagos, líneas y
// presupuestos, consultas, eventos (los días y salones caen en cascada), la ficha y su usuario. Los
// registros de auditoría que el personal dejó sobre esos eventos quedan: audit_log no se borra. El
// usuario se borra solo si es de un cliente: uno del personal tiene auditoría a su nombre.
export async function eliminarCuentaDePractica(clienteId: number) {
  return prisma.$transaction(async (tx) => {
    const cliente = await tx.cliente.findUniqueOrThrow({
      where: { id: clienteId },
      include: { usuario: { select: { id: true, rol: true } } },
    });
    const eventoIds = (
      await tx.evento.findMany({ where: { clienteId }, select: { id: true } })
    ).map(({ id }) => id);

    await tx.pago.deleteMany({ where: { eventoId: { in: eventoIds } } });
    await tx.lineaPresupuesto.deleteMany({
      where: { presupuesto: { eventoId: { in: eventoIds } } },
    });
    await tx.presupuesto.deleteMany({ where: { eventoId: { in: eventoIds } } });
    await tx.solicitud.deleteMany({
      where: { OR: [{ clienteId }, { eventoId: { in: eventoIds } }] },
    });
    await tx.evento.deleteMany({ where: { id: { in: eventoIds } } });
    await tx.cliente.delete({ where: { id: clienteId } });
    if (cliente.usuario?.rol === 'CLIENTE') {
      await tx.usuario.delete({ where: { id: cliente.usuario.id } });
    }

    await registrarAuditoria(tx, {
      entidad: 'Cliente',
      entidadId: clienteId,
      anterior: { cuentaDePractica: `${cliente.correo} (${eventoIds.length} eventos)` },
      nuevo: { cuentaDePractica: 'eliminada' },
    });
  });
}

export type ClientesRepositorio = {
  listarConResumen: typeof listarConResumen;
  buscarConResumen: typeof buscarConResumen;
  listarEventosDeCliente: typeof listarEventosDeCliente;
  contarEventosPorEstado: typeof contarEventosPorEstado;
  existeCliente: typeof existeCliente;
  existeEtiqueta: typeof existeEtiqueta;
  asignarEtiqueta: typeof asignarEtiqueta;
  existeClienteConCorreo: typeof existeClienteConCorreo;
  crearCliente: typeof crearCliente;
  existeOtroClienteConCorreo: typeof existeOtroClienteConCorreo;
  modificarDatos: typeof modificarDatos;
  eliminarCuentaDePractica: typeof eliminarCuentaDePractica;
};
