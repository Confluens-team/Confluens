import {
  esquemaAgendarEvento,
  esquemaEventoAgenda,
  esquemaEventoDetallado,
  esquemaEventoReutilizado,
  esquemaFiltrosAgenda,
  esquemaGuardarObservacionesComanda,
  esquemaGuardarObservacionesEvento,
  esquemaReutilizarEvento,
} from '@confluens/shared';
import { Router } from 'express';
import { z } from 'zod';

import { registroOpenApi } from '../../docs/openapi.js';
import { asincrono } from '../../lib/asincrono.js';
import { autenticar } from '../../middlewares/autenticar.js';
import { autorizar, ROLES_PERSONAL } from '../../middlewares/autorizar.js';
import { limitadorEscrituras } from '../../middlewares/limitadores.js';
import { validar } from '../../middlewares/validar.js';
import {
  agendar,
  cancelar,
  guardarObservaciones,
  guardarObservacionesComanda,
  listar,
  obtener,
  reutilizar,
} from './eventos.controlador.js';

// Detalle de la capa HTTP, no se comparte con el frontend (a diferencia de los esquemas de body).
const esquemaIdParam = z.object({ id: z.coerce.number().int().positive() });

const respuestaEvento = {
  'application/json': { schema: z.object({ data: esquemaEventoDetallado }) },
};

registroOpenApi.registerPath({
  method: 'get',
  path: '/eventos',
  tags: ['Eventos'],
  summary:
    'Agenda del personal interno (HU-15). Sin filtros devuelve los eventos que ocupan el salón ' +
    '(Reservado y Cobrado): los Cancelado no se muestran por defecto. `salonId` y `estado` ' +
    'aceptan varios valores separados por coma (?salonId=1,3)',
  request: { query: esquemaFiltrosAgenda },
  responses: {
    200: {
      description: 'Eventos de la agenda, por fecha y horario de inicio',
      content: { 'application/json': { schema: z.object({ data: z.array(esquemaEventoAgenda) }) } },
    },
    400: { description: 'Un filtro no es válido (fecha, id de salón o estado inexistente)' },
    401: { description: 'Sin sesión' },
    403: { description: 'La sesión no es del personal' },
  },
});

registroOpenApi.registerPath({
  method: 'get',
  path: '/eventos/{id}',
  tags: ['Eventos'],
  summary: 'Obtiene el detalle completo de un evento (HU-15)',
  request: { params: esquemaIdParam },
  responses: {
    200: { description: 'Detalle del evento', content: respuestaEvento },
    404: { description: 'No existe el evento' },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/eventos/{id}/agendar',
  tags: ['Eventos'],
  summary:
    'Fija o cambia distribución, horario y modalidad del evento. No cambia su estado: la reserva la hace el pago del 20% (HU-13)',
  request: {
    params: esquemaIdParam,
    body: { content: { 'application/json': { schema: esquemaAgendarEvento } } },
  },
  responses: {
    200: { description: 'Evento agendado, en el mismo estado que tenía', content: respuestaEvento },
    400: { description: 'Datos inválidos' },
    404: { description: 'No existe el evento o la distribución indicada' },
    409: {
      description:
        'El evento está Cancelado, o el salón ya está ocupado en ese horario por otro evento Reservado o Cobrado (RN-12)',
    },
    422: {
      description:
        'La cantidad de personas supera la capacidad de la distribución, o el fin no es posterior al inicio',
    },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

registroOpenApi.registerPath({
  method: 'patch',
  path: '/eventos/{id}/observaciones-comanda',
  tags: ['Eventos'],
  summary: 'Guarda las notas al pie de la comanda de cocina. Texto libre, interno del personal',
  request: {
    params: esquemaIdParam,
    body: {
      content: { 'application/json': { schema: esquemaGuardarObservacionesComanda } },
    },
  },
  responses: {
    200: { description: 'Observaciones guardadas', content: respuestaEvento },
    400: { description: 'El texto supera los 2000 caracteres' },
    404: { description: 'No existe el evento' },
    409: { description: 'El evento está cancelado' },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

registroOpenApi.registerPath({
  method: 'patch',
  path: '/eventos/{id}/observaciones',
  tags: ['Eventos'],
  summary:
    'Guarda las observaciones de un día del evento (fecha). Texto libre, interno del personal',
  request: {
    params: esquemaIdParam,
    body: {
      content: { 'application/json': { schema: esquemaGuardarObservacionesEvento } },
    },
  },
  responses: {
    200: { description: 'Observaciones guardadas', content: respuestaEvento },
    400: { description: 'El texto supera los 2000 caracteres' },
    404: { description: 'No existe el evento' },
    409: { description: 'El evento está cancelado' },
    422: {
      description:
        'Un evento de varios días necesita la fecha, o la fecha no es de ninguno de sus días',
    },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/eventos/{id}/cancelar',
  tags: ['Eventos'],
  summary:
    'Cancela el evento y libera el salón. Siempre manual: no hay cancelación automática. El plazo de 48 horas hábiles (RN-07) no la bloquea: la web le advierte al personal',
  request: { params: esquemaIdParam },
  responses: {
    200: { description: 'Evento cancelado', content: respuestaEvento },
    404: { description: 'No existe el evento' },
    409: {
      description:
        'El evento no admite cancelación (estado Cobrado o ya Cancelado), o cambió de estado mientras se cancelaba',
    },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/eventos/{id}/reutilizar',
  tags: ['Eventos'],
  summary:
    'Crea una consulta nueva para el mismo cliente con la configuración del evento (HU-24): ' +
    'salones, distribución, tipo de evento, servicios con su modalidad y adicionales, con los ' +
    'precios vigentes proyectados a la fecha nueva. Fecha, personas y jornada vienen en el ' +
    'pedido; las cantidades van por defecto y sin hora. El evento original no se modifica',
  request: {
    params: esquemaIdParam,
    body: { content: { 'application/json': { schema: esquemaReutilizarEvento } } },
  },
  responses: {
    201: {
      description:
        'Consulta creada. Informa los servicios que ya no están en el catálogo y los salones ' +
        'reservados ese día por otro evento (RN-12)',
      content: { 'application/json': { schema: z.object({ data: esquemaEventoReutilizado }) } },
    },
    400: { description: 'Falta la fecha, las personas o la jornada, o la fecha no es futura' },
    404: { description: 'No existe el evento' },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

export const rutasEventos = Router();

// HU-15: la agenda era solo del Administrador del Sistema; la historia es del Responsable de
// Eventos, así que pasa a todo el personal interno. El Cliente sigue afuera (C6 de HU-48).
rutasEventos.get(
  '/',
  autenticar,
  autorizar(...ROLES_PERSONAL),
  validar({ query: esquemaFiltrosAgenda }),
  asincrono(listar),
);
// Detalle y acciones de estado: funciones del panel interno, solo el personal (C6 de HU-48).
rutasEventos.get(
  '/:id',
  autenticar,
  autorizar(...ROLES_PERSONAL),
  validar({ params: esquemaIdParam }),
  asincrono(obtener),
);
rutasEventos.post(
  '/:id/agendar',
  autenticar,
  autorizar(...ROLES_PERSONAL),
  validar({ params: esquemaIdParam, body: esquemaAgendarEvento }),
  asincrono(agendar),
);
// La comanda la escribe cualquiera del personal: es una nota operativa, no una regla de negocio.
rutasEventos.patch(
  '/:id/observaciones-comanda',
  autenticar,
  autorizar(...ROLES_PERSONAL),
  validar({ params: esquemaIdParam, body: esquemaGuardarObservacionesComanda }),
  asincrono(guardarObservacionesComanda),
);
// Las observaciones del evento, igual que las de la comanda, las escribe cualquiera del personal.
rutasEventos.patch(
  '/:id/observaciones',
  autenticar,
  autorizar(...ROLES_PERSONAL),
  validar({ params: esquemaIdParam, body: esquemaGuardarObservacionesEvento }),
  asincrono(guardarObservaciones),
);
rutasEventos.post(
  '/:id/cancelar',
  autenticar,
  autorizar(...ROLES_PERSONAL),
  validar({ params: esquemaIdParam }),
  asincrono(cancelar),
);
// HU-24: solo el personal interno; el Cliente no reutiliza eventos.
rutasEventos.post(
  '/:id/reutilizar',
  autenticar,
  autorizar(...ROLES_PERSONAL),
  limitadorEscrituras,
  validar({ params: esquemaIdParam, body: esquemaReutilizarEvento }),
  asincrono(reutilizar),
);
