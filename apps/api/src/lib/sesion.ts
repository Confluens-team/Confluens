import type { Sesion } from '@confluens/shared';

// Lo mínimo de un usuario para armar su sesión, con la ficha del cliente si la tiene.
export type DatosDeSesion = Sesion & {
  cliente?: { celularVerificadoEn: Date | null } | null;
};

/**
 * La sesión que ve el resto del sistema. Al cliente se le suma si verificó su celular (ADR 0015); el
 * personal no lo verifica y no lleva el campo. Módulo aparte de sesion-vigente.ts, que los tests de
 * rutas reemplazan entero con vi.mock.
 */
export function armarSesion(usuario: DatosDeSesion): Sesion {
  const sesion: Sesion = { id: usuario.id, email: usuario.email, rol: usuario.rol };
  if (usuario.rol !== 'CLIENTE') return sesion;
  return { ...sesion, celularVerificado: !!usuario.cliente?.celularVerificadoEn };
}
