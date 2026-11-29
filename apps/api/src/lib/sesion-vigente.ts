import type { Sesion } from '@confluens/shared';

import { prisma } from './prisma.js';
import { armarSesion } from './sesion.js';

type UsuarioDeSesion = Sesion & {
  versionSesion: number;
  activo: boolean;
  cliente?: { celularVerificadoEn: Date | null } | null;
};

async function buscarUsuario(id: number): Promise<UsuarioDeSesion | null> {
  return prisma.usuario.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      rol: true,
      versionSesion: true,
      activo: true,
      cliente: { select: { celularVerificadoEn: true } },
    },
  });
}

/**
 * M2 de la auditoría de seguridad. El JWT solo prueba que la sesión se emitió alguna vez; sin
 * mirar la base, un usuario borrado o con el rol cambiado seguía operando con el rol viejo
 * mientras renovara la cookie, y ni cerrar sesión ni restablecer la contraseña invalidaban un
 * token ya emitido (por ejemplo, uno robado).
 *
 * Devuelve la sesión tal como está HOY en la base (así un cambio de rol rige en el request
 * siguiente), o null si el usuario ya no existe o su versión de sesión cambió desde que se firmó
 * el token (cerró sesión o restableció la contraseña). Un token sin versión, firmado antes de este
 * control, también es null. Un usuario dado de baja (HU-31 del backlog) también: la baja ya sube la
 * versión, y esto lo sostiene aunque no lo hiciera.
 *
 * La sesión de un cliente lleva `celularVerificado` tal como está hoy en la base (ADR 0015).
 */
export async function sesionVigente(
  sesion: Sesion,
  version: number | null,
  buscar: (id: number) => Promise<UsuarioDeSesion | null> = buscarUsuario,
): Promise<Sesion | null> {
  if (version === null) return null;
  const usuario = await buscar(sesion.id);
  if (!usuario || !usuario.activo || usuario.versionSesion !== version) return null;
  return armarSesion(usuario);
}
