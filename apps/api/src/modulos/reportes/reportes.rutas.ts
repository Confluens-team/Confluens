import {
  esquemaFiltrosReporteIngresos,
  esquemaReporteIngresos,
  ROLES_QUE_VEN_REPORTES,
} from '@confluens/shared';
import { Router } from 'express';
import { z } from 'zod';

import { registroOpenApi } from '../../docs/openapi.js';
import { asincrono } from '../../lib/asincrono.js';
import { TIPO_XLSX } from '../../lib/excel.js';
import { autenticar } from '../../middlewares/autenticar.js';
import { autorizar } from '../../middlewares/autorizar.js';
import { validar } from '../../middlewares/validar.js';
import { exportarIngresos, ingresos } from './reportes.controlador.js';

const sinPermiso = {
  401: { description: 'Sin sesión' },
  403: { description: 'Solo el Gerente General y el Administrador del Sistema' },
};

registroOpenApi.registerPath({
  method: 'get',
  path: '/reportes/ingresos',
  tags: ['Reportes'],
  summary:
    'Reporte de ingresos de un período: total cobrado, por tipo de evento y por salón (HU-21 del backlog)',
  request: { query: esquemaFiltrosReporteIngresos },
  responses: {
    200: {
      description:
        'Pagos vigentes con fecha en el período. Por salón, cada pago suma entero en cada salón del evento',
      content: { 'application/json': { schema: z.object({ data: esquemaReporteIngresos }) } },
    },
    400: { description: 'Fechas inválidas, o hasta anterior a desde' },
    ...sinPermiso,
  },
});

registroOpenApi.registerPath({
  method: 'get',
  path: '/reportes/ingresos/exportar',
  tags: ['Reportes'],
  summary: 'Los pagos del reporte de ingresos en Excel, un renglón por pago (HU-21 del backlog)',
  request: { query: esquemaFiltrosReporteIngresos },
  responses: {
    200: {
      description: 'Archivo .xlsx',
      content: { [TIPO_XLSX]: { schema: z.string() } },
    },
    400: { description: 'Fechas inválidas, o hasta anterior a desde' },
    ...sinPermiso,
  },
});

export const rutasReportes = Router();

// HU-21: los ven el GG y el ADM (ROLES_QUE_VEN_REPORTES, en shared).
const accesoAReportes = [autenticar, autorizar(...ROLES_QUE_VEN_REPORTES)];

rutasReportes.get(
  '/ingresos',
  ...accesoAReportes,
  validar({ query: esquemaFiltrosReporteIngresos }),
  asincrono(ingresos),
);
rutasReportes.get(
  '/ingresos/exportar',
  ...accesoAReportes,
  validar({ query: esquemaFiltrosReporteIngresos }),
  asincrono(exportarIngresos),
);
