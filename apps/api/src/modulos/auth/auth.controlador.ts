import type { CodigoEnviado, PerfilCliente, RespuestaExito, Sesion } from '@confluens/shared';
import type { Request, Response } from 'express';

import {
  NOMBRE_COOKIE_SESION,
  opcionesCookieSesion,
  opcionesLimpiarCookieSesion,
} from '../../lib/jwt.js';
import {
  cambiarCelularSinVerificar,
  cambiarMiContrasena,
  cerrarSesion,
  enviarCodigoCelular,
  iniciarSesion,
  obtenerPerfilCliente,
  registrarCliente,
  restablecerContrasena,
  solicitarRestablecimiento,
  verificarCodigoCelular,
  verificarMiContrasena,
} from './auth.servicio.js';

// El controlador arma la respuesta HTTP; la lógica de negocio vive en el servicio
// (convención de arquitectura.md). req.body ya llegó validado por
// validar({body: esquemaCredenciales}) en auth.rutas.ts.
export async function login(req: Request, res: Response): Promise<void> {
  const { sesion, token } = await iniciarSesion(req.body);
  // El token viaja SOLO en la cookie httpOnly, nunca en el body: si fuera parte
  // de la respuesta JSON, cualquier script en la página (XSS) podría leerlo.
  res.cookie(NOMBRE_COOKIE_SESION, token, opcionesCookieSesion(sesion.rol));
  const cuerpo: RespuestaExito<Sesion> = { data: sesion };
  res.json(cuerpo);
}

export async function logout(req: Request, res: Response): Promise<void> {
  await cerrarSesion(req.cookies?.[NOMBRE_COOKIE_SESION] as string | undefined);
  res.clearCookie(NOMBRE_COOKIE_SESION, opcionesLimpiarCookieSesion());
  res.status(204).send();
}

// Requiere el middleware `autenticar` montado antes en auth.rutas.ts: para cuando
// llega acá, req.usuario ya está garantizado.
export function yo(req: Request, res: Response): void {
  const cuerpo: RespuestaExito<Sesion> = { data: req.usuario! };
  res.json(cuerpo);
}

// Mismo manejo de cookie que login: el cliente queda con la sesión iniciada al registrarse.
export async function registro(req: Request, res: Response): Promise<void> {
  const { sesion, token } = await registrarCliente(req.body);
  res.cookie(NOMBRE_COOKIE_SESION, token, opcionesCookieSesion(sesion.rol));
  const cuerpo: RespuestaExito<Sesion> = { data: sesion };
  res.status(201).json(cuerpo);
}

export async function perfil(req: Request, res: Response): Promise<void> {
  const cuerpo: RespuestaExito<PerfilCliente> = {
    data: await obtenerPerfilCliente(req.usuario!.id),
  };
  res.json(cuerpo);
}

// Responde 204 enseguida, haya o no una cuenta con ese email, y busca y envía después: así la
// respuesta tampoco tarda distinto según si el email existe (C8 de HU-48). Un error al enviar el
// correo se registra en el log; el usuario puede volver a pedir el enlace.
export function olvidoContrasena(req: Request, res: Response): void {
  res.status(204).send();
  solicitarRestablecimiento(req.body.email).catch((error: unknown) => {
    console.error('No se pudo enviar el correo para restablecer la contraseña:', error);
  });
}

// Mismo manejo de cookie que login: con la contraseña nueva queda la sesión iniciada.
// HU-30 del backlog: cambiar la contraseña desde Mi cuenta. Como restablecer, renueva la cookie con
// la versión de sesión nueva: es la única sesión que queda abierta.
export async function cambiarContrasena(req: Request, res: Response): Promise<void> {
  const { sesion, token } = await cambiarMiContrasena(req.usuario!.id, req.body);
  res.cookie(NOMBRE_COOKIE_SESION, token, opcionesCookieSesion(sesion.rol));
  const cuerpo: RespuestaExito<Sesion> = { data: sesion };
  res.json(cuerpo);
}

// Primer paso del cambio desde Mi cuenta: la web pide la contraseña nueva recién con este 204.
export async function verificarContrasena(req: Request, res: Response): Promise<void> {
  await verificarMiContrasena(req.usuario!.id, req.body.actual);
  res.status(204).send();
}

export async function restablecer(req: Request, res: Response): Promise<void> {
  const { sesion, token } = await restablecerContrasena(req.body);
  res.cookie(NOMBRE_COOKIE_SESION, token, opcionesCookieSesion(sesion.rol));
  const cuerpo: RespuestaExito<Sesion> = { data: sesion };
  res.json(cuerpo);
}

// Verificación del celular del cliente (ADR 0015). Las tres rutas usan autenticarSinCelular.
export async function pedirCodigoCelular(req: Request, res: Response): Promise<void> {
  const cuerpo: RespuestaExito<CodigoEnviado> = {
    data: await enviarCodigoCelular(req.usuario!.id),
  };
  res.json(cuerpo);
}

// Devuelve la sesión al día: con `celularVerificado: true`, la web deja pasar al cliente.
export async function verificarCelular(req: Request, res: Response): Promise<void> {
  const cuerpo: RespuestaExito<Sesion> = {
    data: await verificarCodigoCelular(req.usuario!.id, req.body),
  };
  res.json(cuerpo);
}

export async function cambiarCelular(req: Request, res: Response): Promise<void> {
  await cambiarCelularSinVerificar(req.usuario!.id, req.body);
  res.status(204).send();
}
