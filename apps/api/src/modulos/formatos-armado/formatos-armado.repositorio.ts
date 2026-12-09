import { registrarAuditoria } from '../../lib/auditoria.js';
import { prisma } from '../../lib/prisma.js';

// Capa de acceso a datos. Separada del servicio para poder mockearla en los tests de rutas sin
// Postgres, igual que servicios.repositorio.ts.

const CAMPOS_PUBLICOS = { id: true, nombre: true, orden: true, fotoUrl: true } as const;

export async function listar() {
  return prisma.formatoArmado.findMany({ select: CAMPOS_PUBLICOS, orderBy: { orden: 'asc' } });
}

export async function buscarPorId(id: number) {
  return prisma.formatoArmado.findUnique({ where: { id }, select: CAMPOS_PUBLICOS });
}

export async function actualizarFoto(
  id: number,
  fotoUrl: string | null,
  anterior: string | null,
  usuarioId: number,
) {
  return prisma.$transaction(async (tx) => {
    const formato = await tx.formatoArmado.update({
      where: { id },
      data: { fotoUrl },
      select: CAMPOS_PUBLICOS,
    });
    await registrarAuditoria(tx, {
      usuarioId,
      entidad: 'FormatoArmado',
      entidadId: id,
      anterior: { fotoUrl: anterior },
      nuevo: { fotoUrl },
    });
    return formato;
  });
}

export type FormatosArmadoRepositorio = {
  listar: typeof listar;
  buscarPorId: typeof buscarPorId;
  actualizarFoto: typeof actualizarFoto;
};
