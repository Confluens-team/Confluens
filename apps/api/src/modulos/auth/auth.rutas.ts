import {
  esquemaCambiarCelular,
  esquemaCambiarMiContrasena,
  esquemaCodigoEnviado,
  esquemaCredenciales,
  esquemaPerfilCliente,
  esquemaRegistroCliente,
  esquemaRestablecerContrasena,
  esquemaSesion,
  esquemaSolicitarRestablecimiento,
  esquemaVerificarCelular,
} from '@confluens/shared';
import { Router } from 'express';
import { z } from 'zod';

import { registroOpenApi } from '../../docs/openapi.js';
import { asincrono } from '../../lib/asincrono.js';
import { autenticar, autenticarSinCelular } from '../../middlewares/autenticar.js';
import { autorizar } from '../../middlewares/autorizar.js';
import {
  limitadorCodigoCelular,
  limitadorCredenciales,
  limitadorRegistro,
} from '../../middlewares/limitadores.js';
import { validar } from '../../middlewares/validar.js';
import {
  cambiarCelular,
  cambiarContrasena,
  login,
  logout,
  olvidoContrasena,
  pedirCodigoCelular,
  perfil,
  registro,
  restablecer,
  verificarCelular,
  verificarContrasena,
  yo,
} from './auth.controlador.js';

// Body de POST /auth/contrasena/verificar: solo la contraseña actual, con la misma validación.
const esquemaVerificarMiContrasena = esquemaCambiarMiContrasena.pick({ actual: true });

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Inicia sesión y setea la cookie httpOnly con el JWT',
  request: { body: { content: { 'application/json': { schema: esquemaCredenciales } } } },
  responses: {
    200: {
      description: 'Credenciales válidas',
      content: { 'application/json': { schema: z.object({ data: esquemaSesion }) } },
    },
    401: { description: 'Credenciales inválidas' },
    429: { description: 'Demasiados intentos; el límite es por IP y ventana (H2)' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/logout',
  tags: ['Auth'],
  summary: 'Cierra la sesión actual (limpia la cookie)',
  responses: { 204: { description: 'Sesión cerrada' } },
});

registroOpenApi.registerPath({
  method: 'get',
  path: '/auth/yo',
  tags: ['Auth'],
  summary: 'Devuelve la sesión autenticada actual',
  responses: {
    200: {
      description: 'Sesión vigente',
      content: { 'application/json': { schema: z.object({ data: esquemaSesion }) } },
    },
    401: { description: 'No autenticado' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/registro',
  tags: ['Auth'],
  summary: 'Crea la cuenta de un Cliente desde la landing e inicia su sesión',
  request: { body: { content: { 'application/json': { schema: esquemaRegistroCliente } } } },
  responses: {
    201: {
      description: 'Cuenta creada; la cookie de sesión queda seteada',
      content: { 'application/json': { schema: z.object({ data: esquemaSesion }) } },
    },
    400: { description: 'Datos inválidos' },
    409: { description: 'Ya existe una cuenta con ese email o con ese celular' },
    429: { description: 'Demasiados registros desde la misma IP (H2)' },
  },
});

registroOpenApi.registerPath({
  method: 'get',
  path: '/auth/perfil',
  tags: ['Auth'],
  summary: 'Devuelve los datos comerciales del Cliente de la sesión',
  responses: {
    200: {
      description: 'Perfil del cliente',
      content: { 'application/json': { schema: z.object({ data: esquemaPerfilCliente }) } },
    },
    401: { description: 'No autenticado' },
    403: { description: 'La sesión no es de un Cliente' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/contrasena/olvido',
  tags: ['Auth'],
  summary: 'Envía por correo el enlace para restablecer la contraseña (C8 de HU-48)',
  request: {
    body: { content: { 'application/json': { schema: esquemaSolicitarRestablecimiento } } },
  },
  responses: {
    204: {
      description:
        'Siempre la misma respuesta, exista o no una cuenta con ese email, para no revelar ' +
        'qué emails están registrados',
    },
    400: { description: 'El email no tiene un formato válido' },
    429: { description: 'Demasiados intentos; el límite es por IP y ventana (H2)' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/contrasena/restablecer',
  tags: ['Auth'],
  summary: 'Cambia la contraseña con el token del enlace e inicia la sesión',
  request: {
    body: { content: { 'application/json': { schema: esquemaRestablecerContrasena } } },
  },
  responses: {
    200: {
      description: 'Contraseña cambiada; la cookie de sesión queda seteada',
      content: { 'application/json': { schema: z.object({ data: esquemaSesion }) } },
    },
    400: { description: 'Datos inválidos' },
    422: { description: 'El enlace venció, fue adulterado o ya se usó' },
    429: { description: 'Demasiados intentos; el límite es por IP y ventana (H2)' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/contrasena',
  tags: ['Auth'],
  summary:
    'Cambia la contraseña del usuario de la sesión con la actual (HU-30 del backlog). Cierra sus otras sesiones',
  request: { body: { content: { 'application/json': { schema: esquemaCambiarMiContrasena } } } },
  responses: {
    200: {
      description: 'Contraseña cambiada; la cookie de sesión se renueva',
      content: { 'application/json': { schema: z.object({ data: esquemaSesion }) } },
    },
    400: {
      description:
        'Falta la contraseña actual o la nueva no cumple la política (8 a 72 bytes, sin ser trivial)',
    },
    401: { description: 'Sin sesión' },
    422: { description: 'La contraseña actual no es correcta' },
    429: { description: 'Demasiados intentos; el límite es por IP y ventana (H2)' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/contrasena/verificar',
  tags: ['Auth'],
  summary: 'Controla la contraseña actual antes de pedir la nueva, sin cambiar nada (HU-30)',
  request: { body: { content: { 'application/json': { schema: esquemaVerificarMiContrasena } } } },
  responses: {
    204: { description: 'La contraseña actual es correcta' },
    400: { description: 'Falta la contraseña actual' },
    401: { description: 'Sin sesión' },
    422: { description: 'La contraseña actual no es correcta' },
    429: { description: 'Demasiados intentos; el límite es por IP y ventana (H2)' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/celular/codigo',
  tags: ['Auth'],
  summary: 'Manda el código de verificación al celular del cliente, por WhatsApp o SMS (ADR 0015)',
  responses: {
    200: {
      description: 'Código enviado; devuelve el número al que se mandó',
      content: { 'application/json': { schema: z.object({ data: esquemaCodigoEnviado }) } },
    },
    401: { description: 'Sin sesión' },
    403: { description: 'La sesión no es de un Cliente' },
    422: { description: 'El celular ya está verificado, o Bird no acepta ese número' },
    429: { description: 'Demasiados códigos pedidos (por IP o el tope de Bird por número)' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/auth/celular/verificar',
  tags: ['Auth'],
  summary: 'Chequea el código y marca el celular del cliente como verificado (ADR 0015)',
  request: { body: { content: { 'application/json': { schema: esquemaVerificarCelular } } } },
  responses: {
    200: {
      description: 'Celular verificado; devuelve la sesión con celularVerificado: true',
      content: { 'application/json': { schema: z.object({ data: esquemaSesion }) } },
    },
    400: { description: 'El código no tiene 6 dígitos' },
    401: { description: 'Sin sesión' },
    403: { description: 'La sesión no es de un Cliente' },
    422: { description: 'Código incorrecto, vencido o con los intentos agotados' },
    429: { description: 'Demasiados intentos (H2)' },
  },
});

registroOpenApi.registerPath({
  method: 'patch',
  path: '/auth/celular',
  tags: ['Auth'],
  summary: 'Corrige el celular del cliente mientras no está verificado (ADR 0015)',
  request: { body: { content: { 'application/json': { schema: esquemaCambiarCelular } } } },
  responses: {
    204: { description: 'Celular cambiado; sigue sin verificar' },
    400: { description: 'No es un celular válido' },
    401: { description: 'Sin sesión' },
    403: { description: 'La sesión no es de un Cliente' },
    409: { description: 'Ya existe una cuenta con ese celular' },
    422: { description: 'El celular ya está verificado' },
  },
});

export const rutasAuth = Router();

// H2 de la auditoría de seguridad: los limitadores van antes de validar() para que el tope corte
// el intento sin tocar la base ni el hasheo de bcrypt.
rutasAuth.post(
  '/login',
  limitadorCredenciales,
  validar({ body: esquemaCredenciales }),
  asincrono(login),
);
rutasAuth.post('/logout', asincrono(logout));
// autenticarSinCelular: el cliente sin verificar también tiene que saber que tiene sesión.
rutasAuth.get('/yo', autenticarSinCelular, yo);
rutasAuth.post(
  '/registro',
  limitadorRegistro,
  validar({ body: esquemaRegistroCliente }),
  asincrono(registro),
);
rutasAuth.get('/perfil', autenticar, autorizar('CLIENTE'), asincrono(perfil));
rutasAuth.post(
  '/contrasena/olvido',
  limitadorCredenciales,
  validar({ body: esquemaSolicitarRestablecimiento }),
  olvidoContrasena,
);
// Cualquier usuario con sesión cambia la suya; el limitador frena que se adivine la actual.
rutasAuth.post(
  '/contrasena',
  limitadorCredenciales,
  autenticar,
  validar({ body: esquemaCambiarMiContrasena }),
  asincrono(cambiarContrasena),
);
rutasAuth.post(
  '/contrasena/verificar',
  limitadorCredenciales,
  autenticar,
  validar({ body: esquemaVerificarMiContrasena }),
  asincrono(verificarContrasena),
);
rutasAuth.post(
  '/contrasena/restablecer',
  limitadorCredenciales,
  validar({ body: esquemaRestablecerContrasena }),
  asincrono(restablecer),
);

// Verificación del celular (ADR 0015): son las únicas rutas que un cliente sin verificar puede usar.
const clienteSinVerificar = [autenticarSinCelular, autorizar('CLIENTE')] as const;
rutasAuth.post(
  '/celular/codigo',
  limitadorCodigoCelular,
  ...clienteSinVerificar,
  asincrono(pedirCodigoCelular),
);
rutasAuth.post(
  '/celular/verificar',
  limitadorCredenciales,
  ...clienteSinVerificar,
  validar({ body: esquemaVerificarCelular }),
  asincrono(verificarCelular),
);
rutasAuth.patch(
  '/celular',
  limitadorCredenciales,
  ...clienteSinVerificar,
  validar({ body: esquemaCambiarCelular }),
  asincrono(cambiarCelular),
);
