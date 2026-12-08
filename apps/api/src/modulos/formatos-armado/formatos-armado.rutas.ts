import {
  esquemaActualizarFotoFormato,
  esquemaFormatoArmado,
  ROLES_QUE_CAMBIAN_FOTOS,
} from '@confluens/shared';
import { Router } from 'express';
import { z } from 'zod';

import { registroOpenApi } from '../../docs/openapi.js';
import { asincrono } from '../../lib/asincrono.js';
import { autenticar } from '../../middlewares/autenticar.js';
import { autorizar } from '../../middlewares/autorizar.js';
import { validar } from '../../middlewares/validar.js';
import { actualizarFoto, listar } from './formatos-armado.controlador.js';

const esquemaParamsId = z.object({ id: z.coerce.number().int().positive() });

registroOpenApi.registerPath({
  method: 'get',
  path: '/formatos-armado',
  tags: ['Formatos de armado'],
  summary: 'Lista los formatos de armado de la landing con su foto, sin autenticación',
  responses: {
    200: {
      description: 'Los cinco formatos, en el orden de la landing',
      content: {
        'application/json': { schema: z.object({ data: z.array(esquemaFormatoArmado) }) },
      },
    },
  },
});

registroOpenApi.registerPath({
  method: 'patch',
  path: '/formatos-armado/{id}/foto',
  tags: ['Formatos de armado'],
  summary: 'Asigna o quita la foto de un formato de armado de la landing',
  request: {
    params: esquemaParamsId,
    body: { content: { 'application/json': { schema: esquemaActualizarFotoFormato } } },
  },
  responses: {
    200: {
      description: 'Formato actualizado; el cambio queda registrado en audit_log',
      content: { 'application/json': { schema: z.object({ data: esquemaFormatoArmado }) } },
    },
    401: { description: 'Sin sesión activa' },
    403: { description: 'Solo el Gerente General y el Administrador del Sistema' },
    404: { description: 'No existe el formato indicado' },
  },
});

export const rutasFormatosArmado = Router();

rutasFormatosArmado.get('/', asincrono(listar));
// Mismos roles que la foto de un salón o de un servicio (HU-56).
rutasFormatosArmado.patch(
  '/:id/foto',
  autenticar,
  autorizar(...ROLES_QUE_CAMBIAN_FOTOS),
  validar({ params: esquemaParamsId, body: esquemaActualizarFotoFormato }),
  asincrono(actualizarFoto),
);
