import { Router } from 'express';
import { z } from 'zod';

import { registroOpenApi } from '../../docs/openapi.js';
import { asincrono } from '../../lib/asincrono.js';
import { autenticar } from '../../middlewares/autenticar.js';
import { autorizar, ROLES_PERSONAL } from '../../middlewares/autorizar.js';
import { listar } from './feriados.controlador.js';

// No es una entidad del dominio: el esquema queda acá, como el de /salud.
const esquemaFeriados = z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/));

registroOpenApi.registerPath({
  method: 'get',
  path: '/feriados',
  tags: ['Feriados'],
  summary:
    'Fechas de los feriados nacionales y días puente (año anterior, actual y siguiente). El panel las usa para el plazo de cancelación en días hábiles (RN-07)',
  responses: {
    200: {
      description:
        'Fechas AAAA-MM-DD. Vacío si las fuentes externas no responden: el plazo queda de lunes a viernes',
      content: { 'application/json': { schema: z.object({ data: esquemaFeriados }) } },
    },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

// Solo el personal: el aviso de cancelación fuera de plazo está en el panel.
export const rutasFeriados = Router();

rutasFeriados.get('/', autenticar, autorizar(...ROLES_PERSONAL), asincrono(listar));
