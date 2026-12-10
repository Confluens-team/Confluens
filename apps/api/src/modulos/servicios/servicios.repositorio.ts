import type { CrearServicio, ModificarServicio } from '@confluens/shared';

import { registrarAuditoria } from '../../lib/auditoria.js';
import { prisma } from '../../lib/prisma.js';
import { obtenerTramosIncremento } from '../presupuestos/presupuestos.repositorio.js';
import {
  cambioDeServicioRecalcula,
  marcarPreciosDesactualizados,
} from '../presupuestos/presupuestos.servicio.js';

// Capa de acceso a datos del módulo. Separada del servicio para poder inyectar un fake en
// servicios.servicio.test.ts (sin tocar Prisma) y para poder mockear el módulo entero en
// servicios.rutas.test.ts (sin necesitar Postgres corriendo) — mismo criterio que auth (HU-27).

// Orden alfabético: es un catálogo de consulta (HU-32 solo agrega el alta), no hay un criterio de
// negocio que justifique otro orden como en salones (HU-01, por capacidad).
export async function listarActivos() {
  return prisma.servicio.findMany({
    where: { activo: true },
    orderBy: { nombre: 'asc' },
  });
}

// HU-35 del backlog: Servicios y precios muestra también los dados de baja, para reactivarlos. Mismo
// orden que el de los activos.
export async function listarTodos() {
  return prisma.servicio.findMany({ orderBy: { nombre: 'asc' } });
}

// Catálogo del canal público (HU-07). Solo los activos, igual que el listado interno, y con un
// select explícito que deja afuera precio, unidadMedida, porPersona y tercerizado: son datos de
// presupuestación, no información de referencia. La landing no muestra precios — la vista con
// precios sin IVA es para el cliente registrado (Sprint 2).
// Orden por categoría y después por nombre: la landing agrupa por categoría, así que viene listo
// para recorrer sin reordenar en la web. Los servicios sin categoría quedan al final (nulls last).
export async function listarPublicos() {
  return prisma.servicio.findMany({
    where: { activo: true },
    select: {
      id: true,
      nombre: true,
      descripcion: true,
      categoria: true,
      fotoUrl: true,
    },
    orderBy: [{ categoria: { sort: 'asc', nulls: 'last' } }, { nombre: 'asc' }],
  });
}

// Chequeo de duplicados del alta y de la modificación (HU-32). El nombre es único sin distinguir
// mayúsculas (equipo, 03/11/2026): el índice @unique de la base es exacto, así que se busca así,
// como en los medios de pago (HU-19).
export async function buscarPorNombre(nombre: string) {
  return prisma.servicio.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' } } });
}

// "activo" se fija en true acá, no lo decide quien llama: HU-32 no tiene alta de servicio inactivo
// (ver comentario en packages/shared/src/esquemas/servicio.esquema.ts).
export async function crear(datos: CrearServicio) {
  return prisma.$transaction(async (tx) => {
    const servicio = await tx.servicio.create({ data: { ...datos, activo: true } });
    await registrarAuditoria(tx, {
      entidad: 'Servicio',
      entidadId: servicio.id,
      anterior: null,
      nuevo: servicio,
    });
    return servicio;
  });
}

export async function buscarPorId(id: number) {
  return prisma.servicio.findUnique({ where: { id } });
}

// Asigna la foto del servicio en la landing y audita el cambio en la misma transacción, con el
// mismo criterio que salones.repositorio.ts (HU-08, criterio 4).
export async function actualizarLanding(
  id: number,
  fotoUrl: string | null,
  anterior: string | null,
  usuarioId: number,
) {
  return prisma.$transaction(async (tx) => {
    const servicio = await tx.servicio.update({ where: { id }, data: { fotoUrl } });
    await registrarAuditoria(tx, {
      usuarioId,
      entidad: 'Servicio',
      entidadId: id,
      anterior: { fotoUrl: anterior },
      nuevo: { fotoUrl },
    });
    return servicio;
  });
}

// HU-32 (Sprint 4): modifica los datos del catálogo. Si cambia el precio, el porcentaje propio
// (HU-34) o si es tercerizado, en la misma transacción se marcan los presupuestos Estimado de eventos
// EnConsulta que usan el servicio y quedaron con el precio anterior, para que el Responsable de
// Eventos decida si los recalcula (Franco, 10/12/2026). Los Confirmado y los Expirado no se tocan.
export async function modificar(id: number, datos: ModificarServicio) {
  return prisma.$transaction(
    async (tx) => {
      const anterior = await tx.servicio.findUniqueOrThrow({ where: { id } });
      const servicio = await tx.servicio.update({ where: { id }, data: datos });
      await registrarAuditoria(tx, {
        entidad: 'Servicio',
        entidadId: id,
        anterior,
        nuevo: servicio,
      });
      if (cambioDeServicioRecalcula(anterior, servicio)) {
        await marcarPreciosDesactualizados(await obtenerTramosIncremento(tx), tx, {
          servicioId: id,
        });
      }
      return servicio;
    },
    // Como el cambio de los tramos: el recálculo puede tocar muchos presupuestos.
    { timeout: 30_000 },
  );
}

// HU-35 del backlog: baja lógica o reactivación. Se audita en la misma transacción; la auditoría la
// clasifica como baja cuando `activo` pasa a false (tipoDeAccion en shared). Las líneas de los
// presupuestos no se tocan: guardan su propio precio (RN-03).
export async function cambiarEstado(id: number, activo: boolean) {
  return prisma.$transaction(async (tx) => {
    const anterior = await tx.servicio.findUniqueOrThrow({ where: { id } });
    const servicio = await tx.servicio.update({ where: { id }, data: { activo } });
    await registrarAuditoria(tx, {
      entidad: 'Servicio',
      entidadId: id,
      anterior,
      nuevo: servicio,
    });
    return servicio;
  });
}

export type ServiciosRepositorio = {
  listarActivos: typeof listarActivos;
  listarTodos: typeof listarTodos;
  listarPublicos: typeof listarPublicos;
  buscarPorNombre: typeof buscarPorNombre;
  buscarPorId: typeof buscarPorId;
  crear: typeof crear;
  actualizarLanding: typeof actualizarLanding;
  modificar: typeof modificar;
  cambiarEstado: typeof cambiarEstado;
};
