import type {
  CambiarCelular,
  CambiarMiContrasena,
  CodigoEnviado,
  Credenciales,
  PerfilCliente,
  RegistroCliente,
  RestablecerContrasena,
  Sesion,
  VerificarCelular,
} from '@confluens/shared';

import { Prisma } from '../../generated/prisma/client.js';
import { compararContrasena, hashearContrasena } from '../../lib/contrasena.js';
import { type Correo, enviarCorreo } from '../../lib/correo.js';
import { ErrorApi } from '../../lib/errores.js';
import {
  firmarToken,
  firmarTokenRestablecimiento,
  usuarioDelTokenRestablecimiento,
  verificarToken,
  verificarTokenRestablecimiento,
  versionDelToken,
} from '../../lib/jwt.js';
import { armarSesion } from '../../lib/sesion.js';
import {
  type ProveedorVerificacion,
  proveedorVerificacion,
} from '../../lib/verificacion-celular.js';
import * as authRepositorioReal from './auth.repositorio.js';
import type {
  AuthRepositorio,
  CelularRepositorio,
  CierreSesionRepositorio,
  RegistroRepositorio,
  RestablecimientoRepositorio,
} from './auth.repositorio.js';

// Hash bcrypt fijo de un valor arbitrario, sin usuario asociado. Se compara contra
// él cuando el email no existe, para que iniciarSesion() tarde lo mismo (una
// operación de bcrypt.compare) exista o no la cuenta. Sin esto, un atacante podría
// medir el tiempo de respuesta para enumerar qué emails están registrados: buscar
// en la base es rápido y devolvería antes que un intento con email inexistente.
const HASH_DUMMY = '$2b$10$oXlaoV0.SaEDkKBpGZyhrO2uxZ5F31Sd5wE9reWYpplLsAymkW3Q6';

/**
 * Valida credenciales y, si son correctas, devuelve la sesión y su JWT firmado.
 * `repositorio` tiene un default para uso real; en los tests unitarios se pasa un
 * fake para no tocar Prisma/la base de datos (ver auth.servicio.test.ts).
 *
 * Criterio 2 (sprint-01.md): ante contraseña incorrecta o email inexistente, se
 * responde el mismo error genérico — nunca se indica cuál de los dos datos falló.
 */
export async function iniciarSesion(
  credenciales: Credenciales,
  repositorio: AuthRepositorio = authRepositorioReal,
): Promise<{ sesion: Sesion; token: string }> {
  const usuario = await repositorio.buscarUsuarioPorEmail(credenciales.email);

  const hashAComparar = usuario?.hashContrasena ?? HASH_DUMMY;
  const contrasenaValida = await compararContrasena(credenciales.contrasena, hashAComparar);

  // HU-31 del backlog: un usuario dado de baja no inicia sesión. Mismo error genérico que una
  // contraseña incorrecta, para no revelar qué cuentas existen.
  if (!usuario || !contrasenaValida || !usuario.activo) {
    throw ErrorApi.noAutenticado();
  }

  const sesion = armarSesion(usuario);
  const token = firmarToken(sesion, usuario.versionSesion);
  return { sesion, token };
}

const MENSAJE_EMAIL_REGISTRADO = 'Ya existe una cuenta con ese email. Iniciá sesión.';
const MENSAJE_TELEFONO_REGISTRADO =
  'Ya existe una cuenta con ese celular. Iniciá sesión o usá otro número.';

/**
 * Crea la cuenta de un Cliente desde la landing y lo deja con la sesión iniciada, para que pase
 * directo al cotizador. El rol es siempre CLIENTE: el canal público nunca da de alta personal.
 *
 * Un email ya registrado se rechaza con 409. A diferencia del login, acá sí se informa: quien se
 * está registrando necesita saber que tiene que iniciar sesión en vez de crear otra cuenta.
 *
 * Un celular que ya tiene cuenta también se rechaza con 409: es el número al que se le escribe por
 * WhatsApp, así que dos cuentas con el mismo celular dejan al equipo sin saber a quién contesta.
 * La restricción es solo del canal público y no hay índice único en `Cliente.telefono`: el
 * personal sí puede cargar dos fichas con el mismo número (el conmutador de una empresa, por
 * ejemplo), y una ficha sin cuenta no bloquea el registro de nadie.
 */
export async function registrarCliente(
  datos: RegistroCliente,
  repositorio: RegistroRepositorio = authRepositorioReal,
): Promise<{ sesion: Sesion; token: string }> {
  const existente = await repositorio.buscarUsuarioPorEmail(datos.email);
  if (existente) {
    throw ErrorApi.conflicto(MENSAJE_EMAIL_REGISTRADO);
  }

  const conEseTelefono = await repositorio.buscarClientePorTelefono(datos.telefono);
  if (conEseTelefono) {
    throw ErrorApi.conflicto(MENSAJE_TELEFONO_REGISTRADO);
  }

  let usuario: Awaited<ReturnType<RegistroRepositorio['crearUsuarioCliente']>>;
  try {
    usuario = await repositorio.crearUsuarioCliente({
      email: datos.email,
      hashContrasena: await hashearContrasena(datos.contrasena),
      nombre: datos.nombre,
      apellido: datos.apellido,
      telefono: datos.telefono,
    });
  } catch (error) {
    // Dos registros simultáneos con el mismo email pasan los dos el chequeo de arriba; el índice
    // único de Usuario.email frena al segundo (P2002) y se responde el mismo 409, no un 500.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw ErrorApi.conflicto(MENSAJE_EMAIL_REGISTRADO);
    }
    throw error;
  }

  // El celular recién cargado todavía no está verificado (ADR 0015).
  const sesion = armarSesion({ ...usuario, cliente: null });
  return { sesion, token: firmarToken(sesion, usuario.versionSesion) };
}

// Datos comerciales del Cliente de la sesión. 404 si el usuario no tiene ficha de Cliente (por
// ejemplo, un usuario del personal que llegó acá por error).
export async function obtenerPerfilCliente(usuarioId: number): Promise<PerfilCliente> {
  const cliente = await authRepositorioReal.buscarClientePorUsuarioId(usuarioId);
  if (!cliente) {
    throw ErrorApi.noEncontrado('La sesión no corresponde a un cliente');
  }
  return {
    nombre: cliente.nombre,
    apellido: cliente.apellido,
    telefono: cliente.telefono,
    correo: cliente.correo,
  };
}

// Mismo origen que usa app.ts para CORS: el enlace del correo abre la web.
const URL_FRONTEND = process.env['FRONTEND_URL'] ?? 'http://localhost:5173';

function correoDeRestablecimiento(para: string, enlace: string): Correo {
  const asunto = 'Restablecé tu contraseña de Los Abuelos';
  const texto =
    'Recibimos un pedido para restablecer la contraseña de tu cuenta.\n\n' +
    `Para elegir una nueva, abrí este enlace (vence en 30 minutos y sirve una sola vez):\n${enlace}\n\n` +
    'Si no lo pediste, ignorá este correo: tu contraseña no cambia.';
  const html =
    '<p>Recibimos un pedido para restablecer la contraseña de tu cuenta.</p>' +
    `<p><a href="${enlace}">Elegir una contraseña nueva</a></p>` +
    '<p>El enlace vence en 30 minutos y sirve una sola vez.</p>' +
    '<p>Si no lo pediste, ignorá este correo: tu contraseña no cambia.</p>';
  return { para, asunto, texto, html };
}

/**
 * C8 de HU-48: manda el enlace para restablecer la contraseña, a clientes y al personal. Si el
 * email no tiene cuenta no hace nada: el controlador responde lo mismo en los dos casos, así el
 * formulario no sirve para averiguar qué emails están registrados.
 */
export async function solicitarRestablecimiento(
  email: string,
  repositorio: AuthRepositorio = authRepositorioReal,
  enviar: (correo: Correo) => Promise<void> = enviarCorreo,
): Promise<void> {
  const usuario = await repositorio.buscarUsuarioPorEmail(email);
  // Un usuario dado de baja (HU-31 del backlog) tampoco recibe el enlace.
  if (!usuario || !usuario.activo) return;

  const token = firmarTokenRestablecimiento(usuario.id, usuario.hashContrasena);
  const enlace = `${URL_FRONTEND}/restablecer-contrasena?token=${encodeURIComponent(token)}`;
  await enviar(correoDeRestablecimiento(usuario.email, enlace));
}

const MENSAJE_ENLACE_INVALIDO = 'El enlace venció o ya se usó. Pedí uno nuevo.';

/**
 * Cambia la contraseña con el token del enlace y deja la sesión iniciada, como el login. Un token
 * vencido, adulterado o ya usado (la contraseña cambió desde que se firmó) se rechaza con 422.
 */
export async function restablecerContrasena(
  { token, contrasena }: RestablecerContrasena,
  repositorio: RestablecimientoRepositorio = authRepositorioReal,
): Promise<{ sesion: Sesion; token: string }> {
  const id = usuarioDelTokenRestablecimiento(token);
  const usuario = id ? await repositorio.buscarUsuarioPorId(id) : null;
  if (
    !usuario ||
    !usuario.activo ||
    !verificarTokenRestablecimiento(token, usuario.hashContrasena)
  ) {
    throw ErrorApi.reglaNegocio(MENSAJE_ENLACE_INVALIDO);
  }

  // Cambiar la contraseña sube la versión de sesión: las sesiones abiertas con la contraseña
  // anterior caen (M2) y solo queda viva la que se emite acá.
  const version = await repositorio.actualizarContrasena(
    usuario.id,
    await hashearContrasena(contrasena),
  );
  const sesion = armarSesion(usuario);
  return { sesion, token: firmarToken(sesion, version) };
}

const MENSAJE_CONTRASENA_ACTUAL = 'La contraseña actual no es correcta';

/**
 * Primer paso para cambiar la contraseña desde Mi cuenta: controla la actual antes de pedir la nueva.
 * No habilita nada por sí solo: cambiarMiContrasena() la vuelve a controlar al guardar. Una contraseña
 * incorrecta responde 422 y no 401, para no sacar de la sesión a quien solo se equivocó al tipearla.
 */
export async function verificarMiContrasena(
  usuarioId: number,
  actual: string,
  repositorio: Pick<RestablecimientoRepositorio, 'buscarUsuarioPorId'> = authRepositorioReal,
) {
  const usuario = await repositorio.buscarUsuarioPorId(usuarioId);
  if (!usuario) throw ErrorApi.noAutenticado();
  if (!(await compararContrasena(actual, usuario.hashContrasena))) {
    throw ErrorApi.reglaNegocio(MENSAJE_CONTRASENA_ACTUAL, [
      { campo: 'actual', mensaje: MENSAJE_CONTRASENA_ACTUAL },
    ]);
  }
  return usuario;
}

/**
 * HU-30 del backlog: cada usuario cambia su contraseña desde Mi cuenta, con la actual (PO,
 * 06/11/2026). Como restablecerla, sube la versión de sesión: las demás sesiones abiertas se cierran
 * y queda viva solo la que se emite acá.
 */
export async function cambiarMiContrasena(
  usuarioId: number,
  { actual, nueva }: CambiarMiContrasena,
  repositorio: RestablecimientoRepositorio = authRepositorioReal,
): Promise<{ sesion: Sesion; token: string }> {
  const usuario = await verificarMiContrasena(usuarioId, actual, repositorio);
  const version = await repositorio.actualizarContrasena(
    usuario.id,
    await hashearContrasena(nueva),
  );
  const sesion = armarSesion(usuario);
  return { sesion, token: firmarToken(sesion, version) };
}

/**
 * Cierra la sesión del lado del servidor (M2 de la auditoría de seguridad). Borrar la cookie no
 * alcanza: un token copiado seguiría sirviendo hasta vencer. Subir la versión de sesión del usuario
 * invalida todos sus tokens emitidos, en todos sus dispositivos. Sin token válido no hay a quién
 * cerrarle la sesión y no hace nada: el logout responde igual (204) en los dos casos.
 *
 * La versión del token viaja al repositorio, que solo invalida si sigue siendo la vigente. La firma
 * y el vencimiento no alcanzan: un token robado que el usuario ya dejó sin efecto (cerró sesión o
 * restableció la contraseña) seguía pudiendo cerrarle las sesiones nuevas hasta vencer.
 */
export async function cerrarSesion(
  token: string | undefined,
  repositorio: CierreSesionRepositorio = authRepositorioReal,
): Promise<void> {
  const sesion = token ? verificarToken(token) : null;
  const version = token ? versionDelToken(token) : null;
  if (sesion && version !== null) await repositorio.invalidarSesiones(sesion.id, version);
}

// Verificación del celular del cliente con Bird Verify (ADR 0015). -------------------------------

const MENSAJE_YA_VERIFICADO = 'Tu celular ya está verificado';
const MENSAJE_CODIGO_INCORRECTO = 'El código no es correcto. Revisalo y probá de nuevo.';
const MENSAJE_CODIGO_VENCIDO = 'El código venció o ya no sirve. Pedí uno nuevo.';
const MENSAJE_SIN_INTENTOS = 'Te equivocaste demasiadas veces con ese código. Pedí uno nuevo.';

async function clienteDeLaSesion(usuarioId: number, repositorio: CelularRepositorio) {
  const cliente = await repositorio.buscarClientePorUsuarioId(usuarioId);
  if (!cliente) throw ErrorApi.noEncontrado('La sesión no corresponde a un cliente');
  return cliente;
}

/**
 * Manda el código al celular de la ficha del cliente: por WhatsApp y, si no se puede, por SMS (lo
 * decide Bird). Un celular ya verificado responde 422: no hay nada que verificar y cada código cuesta.
 */
export async function enviarCodigoCelular(
  usuarioId: number,
  repositorio: CelularRepositorio = authRepositorioReal,
  proveedor: ProveedorVerificacion = proveedorVerificacion(),
): Promise<CodigoEnviado> {
  const cliente = await clienteDeLaSesion(usuarioId, repositorio);
  if (cliente.celularVerificadoEn) throw ErrorApi.reglaNegocio(MENSAJE_YA_VERIFICADO);
  await proveedor.enviar(cliente.telefono);
  return { celular: cliente.telefono };
}

/**
 * Chequea el código. Si es correcto marca el celular como verificado y devuelve la sesión al día, con
 * `celularVerificado: true`. Un código incorrecto, vencido o con los intentos agotados responde 422
 * con el detalle en el campo `codigo`.
 */
export async function verificarCodigoCelular(
  usuarioId: number,
  { codigo }: VerificarCelular,
  repositorio: CelularRepositorio & RestablecimientoRepositorio = authRepositorioReal,
  proveedor: ProveedorVerificacion = proveedorVerificacion(),
): Promise<Sesion> {
  const cliente = await clienteDeLaSesion(usuarioId, repositorio);
  if (!cliente.celularVerificadoEn) {
    const resultado = await proveedor.chequear(cliente.telefono, codigo);
    if (resultado.estado !== 'verificado') {
      const mensaje =
        resultado.estado === 'incorrecto'
          ? MENSAJE_CODIGO_INCORRECTO
          : resultado.estado === 'agotado'
            ? MENSAJE_SIN_INTENTOS
            : MENSAJE_CODIGO_VENCIDO;
      throw ErrorApi.reglaNegocio(mensaje, [{ campo: 'codigo', mensaje }]);
    }
    await repositorio.marcarCelularVerificado(cliente.id);
  }
  const usuario = await repositorio.buscarUsuarioPorId(usuarioId);
  if (!usuario) throw ErrorApi.noAutenticado();
  return armarSesion(usuario);
}

/**
 * El cliente corrige su celular antes de verificarlo (por ejemplo, se equivocó al registrarse). Las
 * mismas reglas que el registro: celular válido (lo controla el schema) y sin otra cuenta con ese
 * número (409). Uno ya verificado no se cambia por acá: ese número es de él y lo corrige el personal.
 */
export async function cambiarCelularSinVerificar(
  usuarioId: number,
  { telefono }: CambiarCelular,
  repositorio: CelularRepositorio = authRepositorioReal,
): Promise<void> {
  const cliente = await clienteDeLaSesion(usuarioId, repositorio);
  if (cliente.celularVerificadoEn) throw ErrorApi.reglaNegocio(MENSAJE_YA_VERIFICADO);
  if (telefono === cliente.telefono) return;
  const otro = await repositorio.buscarClientePorTelefono(telefono);
  if (otro && otro.id !== cliente.id) throw ErrorApi.conflicto(MENSAJE_TELEFONO_REGISTRADO);
  await repositorio.cambiarCelular(cliente.id, telefono);
}
