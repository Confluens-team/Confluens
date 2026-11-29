import { registrarAuditoria } from '../../lib/auditoria.js';
import { olvidarActividad } from '../../lib/actividad.js';
import { prisma } from '../../lib/prisma.js';

// Capa de acceso a datos del módulo auth. Separada del servicio para poder
// inyectar un fake en los tests unitarios de auth.servicio.ts sin tocar Prisma
// (ver auth.servicio.test.ts) y para poder mockear el módulo entero
// (`vi.mock('./auth.repositorio.js')`) en los tests de integración de las rutas,
// que así no requieren una base de datos real corriendo en CI.
// Con la ficha del cliente, para saber si verificó su celular (ADR 0015). El personal no tiene.
const CON_CELULAR = { cliente: { select: { celularVerificadoEn: true } } } as const;

export async function buscarUsuarioPorEmail(email: string) {
  return prisma.usuario.findUnique({ where: { email }, include: CON_CELULAR });
}

// Alta de la cuenta del Cliente en el canal público. Usuario y Cliente se crean juntos. Si ya
// existe una ficha con ese correo sin cuenta (las que el personal cargó antes de que los clientes
// solo se dieran de alta registrándose, ver dominio.md), se le vincula el usuario nuevo en vez de
// duplicar la ficha comercial (C7 de HU-48). Al vincular se reemplaza el teléfono por el celular validado del registro: es el
// número al que se le escribe por WhatsApp (wa.me), y el que cargó el personal no pasó por esa
// validación.
export async function crearUsuarioCliente(datos: {
  email: string;
  hashContrasena: string;
  nombre: string;
  apellido: string;
  telefono: string;
}) {
  return prisma.$transaction(async (tx) => {
    const usuario = await tx.usuario.create({
      data: { email: datos.email, hashContrasena: datos.hashContrasena, rol: 'CLIENTE' },
    });

    const clienteExistente = await tx.cliente.findFirst({
      where: { correo: datos.email, usuarioId: null },
    });
    if (clienteExistente) {
      await tx.cliente.update({
        where: { id: clienteExistente.id },
        // ADR 0015: el celular del registro todavía no está verificado.
        data: { usuarioId: usuario.id, telefono: datos.telefono, celularVerificadoEn: null },
      });
    } else {
      await tx.cliente.create({
        data: {
          nombre: datos.nombre,
          apellido: datos.apellido,
          telefono: datos.telefono,
          correo: datos.email,
          usuarioId: usuario.id,
        },
      });
    }

    return usuario;
  });
}

// Cliente que ya tiene cuenta usando ese celular. El filtro `usuarioId` no es null es lo que
// importa: una ficha que el personal cargó y todavía no tiene cuenta no debe bloquear el registro,
// porque es justo la ficha que se le va a vincular (C7 de HU-48). El teléfono llega normalizado a
// E.164 por esquemaCelular, así que la comparación exacta alcanza.
export async function buscarClientePorTelefono(telefono: string) {
  return prisma.cliente.findFirst({ where: { telefono, usuarioId: { not: null } } });
}

export async function buscarUsuarioPorId(id: number) {
  return prisma.usuario.findUnique({ where: { id }, include: CON_CELULAR });
}

// Cambia la contraseña y sube la versión de sesión (M2): devuelve la versión nueva, con la que se
// firma la única sesión que queda viva.
//
// HU-25 del backlog: si es del personal, queda en la auditoría a su nombre (la cambia él mismo, desde
// Mi cuenta o con el enlace del correo), sin el valor. La del cliente no: es del canal público.
export async function actualizarContrasena(id: number, hashContrasena: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const usuario = await tx.usuario.update({
      where: { id },
      data: { hashContrasena, versionSesion: { increment: 1 } },
      select: { versionSesion: true, rol: true },
    });
    if (usuario.rol !== 'CLIENTE') {
      await registrarAuditoria(tx, {
        usuarioId: id,
        entidad: 'Usuario',
        entidadId: id,
        anterior: { contrasena: null },
        nuevo: { contrasena: '(cambiada)' },
      });
    }
    return usuario.versionSesion;
  });
}

// Cierre de sesión (M2): subir la versión invalida todos los tokens emitidos hasta ahora para ese
// usuario, en todos sus dispositivos. Solo si `version` es la vigente: un token que ya se invalidó
// (otro logout, contraseña restablecida) no le puede cerrar la sesión a quien la abrió después.
// updateMany para no fallar si el usuario ya no existe o su versión ya cambió.
export async function invalidarSesiones(id: number, version: number): Promise<void> {
  const { count } = await prisma.usuario.updateMany({
    where: { id, versionSesion: version },
    // Sin sesión, sin marca de actividad: pasa a «sin sesión» de inmediato en Personal.
    data: { versionSesion: { increment: 1 }, ultimaActividad: null },
  });
  if (count > 0) olvidarActividad(id);
}

export async function buscarClientePorUsuarioId(usuarioId: number) {
  return prisma.cliente.findUnique({ where: { usuarioId } });
}

// ADR 0015: el cliente verificó su celular con el código. No pasa por la auditoría: es del canal
// público, como su contraseña.
export async function marcarCelularVerificado(clienteId: number): Promise<void> {
  await prisma.cliente.update({
    where: { id: clienteId },
    data: { celularVerificadoEn: new Date() },
  });
}

// El cliente corrige su celular antes de verificarlo. Queda sin verificar hasta cargar el código.
export async function cambiarCelular(clienteId: number, telefono: string): Promise<void> {
  await prisma.cliente.update({
    where: { id: clienteId },
    data: { telefono, celularVerificadoEn: null },
  });
}

export type AuthRepositorio = {
  buscarUsuarioPorEmail: typeof buscarUsuarioPorEmail;
};

export type RestablecimientoRepositorio = AuthRepositorio & {
  buscarUsuarioPorId: typeof buscarUsuarioPorId;
  actualizarContrasena: typeof actualizarContrasena;
};

// Tipo aparte (y no más campos en AuthRepositorio) para que los fakes de iniciarSesion en
// auth.servicio.test.ts no tengan que implementar funciones que ese flujo no usa.
export type RegistroRepositorio = AuthRepositorio & {
  buscarClientePorTelefono: typeof buscarClientePorTelefono;
  crearUsuarioCliente: typeof crearUsuarioCliente;
};

export type CelularRepositorio = {
  buscarClientePorUsuarioId: typeof buscarClientePorUsuarioId;
  buscarClientePorTelefono: typeof buscarClientePorTelefono;
  marcarCelularVerificado: typeof marcarCelularVerificado;
  cambiarCelular: typeof cambiarCelular;
};

export type CierreSesionRepositorio = {
  invalidarSesiones: typeof invalidarSesiones;
};
