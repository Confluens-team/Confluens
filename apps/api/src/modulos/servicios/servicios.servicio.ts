import type { CrearServicio, FiltrosServicios, ModificarServicio, Rol } from '@confluens/shared';

import { borrarFotoReemplazada } from '../../lib/cloudinary.js';
import { ErrorApi } from '../../lib/errores.js';
import { comoConflictoSiYaExiste } from '../../lib/prisma-errores.js';
import * as serviciosRepositorioReal from './servicios.repositorio.js';
import type { ServiciosRepositorio } from './servicios.repositorio.js';

// Sin parámetros, solo los activos: es lo que ofrecen el cotizador y el panel al presupuestar. Con
// incluirInactivos, también los dados de baja (HU-35 del backlog), pero solo para el personal: el
// cliente usa este listado en el cotizador (C5 de HU-48) y un servicio dado de baja no se le ofrece.
export async function listarServicios(
  { incluirInactivos }: FiltrosServicios = {},
  rol?: Rol,
  repo: ServiciosRepositorio = serviciosRepositorioReal,
) {
  if (incluirInactivos && rol !== undefined && rol !== 'CLIENTE') return repo.listarTodos();
  return repo.listarActivos();
}

// Catálogo del canal público (HU-07). El recorte de campos vive en el repositorio: es parte de la
// consulta, no una regla que dependa de quién pregunta (ver salones.servicio.ts).
export async function listarServiciosPublicos(
  repo: ServiciosRepositorio = serviciosRepositorioReal,
) {
  return repo.listarPublicos();
}

/**
 * Crea un servicio nuevo en el catálogo.
 *
 * Criterio 4 (sprint-01.md / HU-32): el nombre del servicio identifica el ítem del catálogo, así
 * que se rechaza el alta con 409 CONFLICT si ya existe uno con el mismo nombre — evita duplicados
 * accidentales al cargar el tarifario (ver docs/negocio/tarifario-2026.md).
 *
 * `repo` tiene un default para uso real; en los tests unitarios se pasa un fake para no tocar
 * Prisma/la base de datos (ver servicios.servicio.test.ts), mismo criterio que auth.servicio.ts.
 */
export async function crearServicio(
  datos: CrearServicio,
  repo: ServiciosRepositorio = serviciosRepositorioReal,
) {
  const existente = await repo.buscarPorNombre(datos.nombre);
  if (existente) {
    throw ErrorApi.conflicto(`Ya existe un servicio con el nombre "${existente.nombre}"`);
  }

  return comoConflictoSiYaExiste(
    () => repo.crear(datos),
    `Ya existe un servicio con el nombre "${datos.nombre}"`,
  );
}

// HU-08: asigna (o quita, con null) la foto del servicio en la landing. Igual que en salones, se
// lee el estado anterior para poder auditarlo y se corta con 404 antes de escribir. La foto
// anterior se borra de Cloudinary después de guardar (ADR 0009).
export async function actualizarLandingServicio(
  id: number,
  fotoUrl: string | null,
  usuarioId: number,
  repo: ServiciosRepositorio = serviciosRepositorioReal,
  fotos = { borrarFotoReemplazada },
) {
  const servicio = await repo.buscarPorId(id);
  if (!servicio) throw ErrorApi.noEncontrado('No existe el servicio indicado');

  const fotoAnterior = servicio.fotoUrl;
  const actualizado = await repo.actualizarLanding(id, fotoUrl, fotoAnterior, usuarioId);
  await fotos.borrarFotoReemplazada(fotoAnterior, fotoUrl);
  return actualizado;
}

// HU-32 (Sprint 4): modificar un servicio del catálogo. 404 si no existe y 409 si el nombre nuevo ya
// es de otro servicio, con el mismo criterio que el alta (sin distinguir mayúsculas). Conservar el
// propio nombre, o cambiarle solo las mayúsculas, no choca. Se corta antes de escribir.
export async function modificarServicio(
  id: number,
  datos: ModificarServicio,
  repo: ServiciosRepositorio = serviciosRepositorioReal,
) {
  const servicio = await repo.buscarPorId(id);
  if (!servicio) throw ErrorApi.noEncontrado('No existe el servicio indicado');

  const conEseNombre = await repo.buscarPorNombre(datos.nombre);
  if (conEseNombre && conEseNombre.id !== id) {
    throw ErrorApi.conflicto(`Ya existe un servicio con el nombre "${conEseNombre.nombre}"`);
  }

  return comoConflictoSiYaExiste(
    () => repo.modificar(id, datos),
    `Ya existe un servicio con el nombre "${datos.nombre}"`,
  );
}

// HU-35 del backlog: baja lógica (activo: false) o reactivación (activo: true) de un servicio. 404
// si no existe. Repetir el estado que ya tiene no es un error, pero tampoco escribe: no deja un
// cambio vacío en la auditoría.
export async function cambiarEstadoServicio(
  id: number,
  activo: boolean,
  repo: ServiciosRepositorio = serviciosRepositorioReal,
) {
  const servicio = await repo.buscarPorId(id);
  if (!servicio) throw ErrorApi.noEncontrado('No existe el servicio indicado');
  if (servicio.activo === activo) return servicio;

  return repo.cambiarEstado(id, activo);
}
