import {
  esquemaChoquesDeConsulta,
  esquemaConsultaDetallada,
  esquemaCrearConsultaManual,
  esquemaCrearConsultaSocial,
  esquemaCrearPresupuesto,
  esquemaFecha,
  esquemaFiltrosPresupuestos,
  esquemaModificarPresupuesto,
  esquemaPresupuestoDetallado,
  esquemaPresupuestoListado,
  esquemaDecisionDePrecios,
  esquemaSeguimientoConsulta,
  MAXIMO_DE_DIAS_DE_UN_EVENTO,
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
  crear,
  crearDeEvento,
  crearManual,
  crearSocial,
  darDeBaja,
  listar,
  modificar,
  obtener,
  obtenerChoques,
  ocultar,
  precios,
  seguimiento,
} from './presupuestos.controlador.js';

const esquemaIdParam = z.object({ id: z.coerce.number().int().positive() });
const esquemaEventoIdParam = z.object({ eventoId: z.coerce.number().int().positive() });

// A5 del Sprint 6: los salones que el personal tiene en pantalla, todavía sin guardar, para que el
// aviso de choques los tenga en cuenta. Un `dia` por día del evento, «AAAA-MM-DD:5,6» (un día sin
// salones va como «AAAA-MM-DD:»). Sin `dia`, el aviso usa los salones guardados, como siempre.
// Solo lo usa esta ruta y lo arma a mano el editor de la consulta, por eso vive acá y no en shared.
const FORMATO_DIA_EN_PANTALLA = /^(\d{4}-\d{2}-\d{2}):((?:\d+)(?:,\d+)*)?$/;
const esquemaChoquesEnPantalla = z.object({
  dia: z
    .preprocess(
      (valor) => (valor === undefined || Array.isArray(valor) ? valor : [valor]),
      z
        .array(
          z
            .string()
            .regex(FORMATO_DIA_EN_PANTALLA, 'Cada día va como AAAA-MM-DD:id,id')
            .transform((texto) => {
              const [, fecha, ids] = FORMATO_DIA_EN_PANTALLA.exec(texto)!;
              return { fecha: fecha!, salonIds: ids ? ids.split(',').map(Number) : [] };
            })
            .pipe(
              z.object({
                fecha: esquemaFecha,
                salonIds: z.array(z.number().int().positive()).max(5),
              }),
            ),
        )
        .min(1)
        .max(MAXIMO_DE_DIAS_DE_UN_EVENTO),
    )
    .optional(),
});
const respuestaConsulta = {
  'application/json': { schema: z.object({ data: esquemaConsultaDetallada }) },
};
const erroresDeSesion = {
  401: { description: 'Sin sesión activa' },
  403: { description: 'La sesión no es del personal' },
};

registroOpenApi.registerPath({
  method: 'post',
  path: '/presupuestos',
  tags: ['Presupuestos'],
  summary: 'Genera un presupuesto estimado a partir de salón, fecha, personas y servicios (HU-09)',
  request: { body: { content: { 'application/json': { schema: esquemaCrearPresupuesto } } } },
  responses: {
    201: {
      description: 'Presupuesto Estimado creado, con el evento en consulta y el detalle de líneas',
      content: { 'application/json': { schema: z.object({ data: esquemaPresupuestoDetallado }) } },
    },
    400: { description: 'Datos inválidos' },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es de un cliente ni del personal' },
    404: { description: 'El salón o alguno de los servicios seleccionados no existe' },
    422: { description: 'Alguno de los servicios seleccionados no está activo' },
    429: { description: 'Se pasó el límite de presupuestos por ventana' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/presupuestos/social',
  tags: ['Presupuestos'],
  summary: 'Registra la consulta de un evento social, sin salón ni presupuesto armado (ADR 0008)',
  request: { body: { content: { 'application/json': { schema: esquemaCrearConsultaSocial } } } },
  responses: {
    201: {
      description:
        'Evento social en consulta, sin salón, con su presupuesto Estimado sin armar (sin líneas ni vencimiento)',
      content: { 'application/json': { schema: z.object({ data: esquemaPresupuestoDetallado }) } },
    },
    400: { description: 'Datos inválidos' },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es de un cliente' },
    404: { description: 'La sesión no tiene ficha de cliente, o no existe la solicitud' },
    409: { description: 'La solicitud ya fue tomada' },
    429: { description: 'Se pasó el límite de consultas por ventana' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/presupuestos/manual',
  tags: ['Presupuestos'],
  summary:
    'El personal carga a mano una consulta corporativa o social, para un cliente existente o uno nuevo que se da de alta en la misma operación',
  request: { body: { content: { 'application/json': { schema: esquemaCrearConsultaManual } } } },
  responses: {
    201: {
      description:
        'Evento en consulta con su presupuesto: Estimado y armado si es corporativo, sin armar si es social',
      content: { 'application/json': { schema: z.object({ data: esquemaPresupuestoDetallado }) } },
    },
    400: { description: 'Datos inválidos' },
    ...erroresDeSesion,
    404: { description: 'No existe el cliente, alguno de los salones o alguno de los servicios' },
    409: { description: 'Ya hay un cliente con el correo del cliente nuevo' },
    422: { description: 'Alguno de los servicios no está activo o supera las personas del día' },
    429: { description: 'Se pasó el límite de escrituras por ventana' },
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/presupuestos/para-evento/{eventoId}',
  tags: ['Presupuestos'],
  summary: 'Arma el presupuesto vacío de un evento que todavía no tiene ninguno',
  request: { params: esquemaEventoIdParam },
  responses: {
    201: {
      description: 'Presupuesto sin armar creado (sin líneas, total 0 y sin vigencia)',
      content: { 'application/json': { schema: z.object({ data: esquemaPresupuestoDetallado }) } },
    },
    ...erroresDeSesion,
    404: { description: 'No existe el evento' },
    409: { description: 'El evento está cancelado o ya tiene un presupuesto' },
    429: { description: 'Se pasó el límite de escrituras por ventana' },
  },
});

registroOpenApi.registerPath({
  method: 'get',
  path: '/presupuestos',
  tags: ['Presupuestos'],
  summary: 'Lista los presupuestos con su estado, del más reciente al más antiguo (HU-10)',
  request: { query: esquemaFiltrosPresupuestos },
  responses: {
    200: {
      description: 'Presupuestos que cumplen los filtros; lista vacía si ninguno los cumple',
      content: {
        'application/json': { schema: z.object({ data: z.array(esquemaPresupuestoListado) }) },
      },
    },
    400: { description: 'Filtros inválidos (estado, fechas o rango desde/hasta)' },
    401: { description: 'Sin sesión activa' },
    403: { description: 'La sesión no es del personal' },
  },
});

registroOpenApi.registerPath({
  method: 'get',
  path: '/presupuestos/{id}',
  tags: ['Presupuestos'],
  summary: 'Detalle de una consulta para mostrarla y editarla (HU-12)',
  request: { params: esquemaIdParam },
  responses: {
    200: {
      description: 'La consulta con su evento, cliente, salón y líneas',
      content: respuestaConsulta,
    },
    404: { description: 'No existe el presupuesto' },
    ...erroresDeSesion,
  },
});

registroOpenApi.registerPath({
  method: 'get',
  path: '/presupuestos/{id}/choques',
  tags: ['Presupuestos'],
  summary:
    'Aviso preventivo: los salones que otros eventos ya ocupan en los días de la consulta (HU-50)',
  request: { params: esquemaIdParam, query: esquemaChoquesEnPantalla },
  responses: {
    200: {
      description:
        'Cada día y salón con el evento reservado que lo ocupa y su horario; lista vacía si no hay. Con `dia`, se calcula con los salones de pantalla en vez de los guardados',
      content: { 'application/json': { schema: z.object({ data: esquemaChoquesDeConsulta }) } },
    },
    404: { description: 'No existe el presupuesto' },
    ...erroresDeSesion,
  },
});

registroOpenApi.registerPath({
  method: 'patch',
  path: '/presupuestos/{id}',
  tags: ['Presupuestos'],
  summary:
    'Modifica una consulta (Estimado o Expirado, reinicia su vigencia) o el presupuesto de un evento confirmado (HU-12, RN-09)',
  request: {
    params: esquemaIdParam,
    body: { content: { 'application/json': { schema: esquemaModificarPresupuesto } } },
  },
  responses: {
    200: {
      description:
        'Consulta modificada: en Estimado con 10 días de vigencia, o Confirmado con el estado del evento según lo pagado',
      content: respuestaConsulta,
    },
    400: { description: 'Datos inválidos' },
    404: { description: 'No existe el presupuesto, el salón o un servicio' },
    409: {
      description:
        'El presupuesto está Cancelado o su evento no está en un estado que se pueda modificar, o la fecha o el salón nuevos pisan a otro evento reservado (RN-12)',
    },
    422: {
      description:
        'Se agregó un servicio que no está activo, o a un evento confirmado se le sacó el salón',
    },
    ...erroresDeSesion,
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/presupuestos/{id}/dar-de-baja',
  tags: ['Presupuestos'],
  summary: 'Da de baja una consulta: pasa a Cancelado (HU-12, RN-08)',
  request: { params: esquemaIdParam },
  responses: {
    200: { description: 'Consulta cancelada', content: respuestaConsulta },
    404: { description: 'No existe el presupuesto' },
    409: { description: 'El presupuesto no está Estimado ni Expirado' },
    ...erroresDeSesion,
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/presupuestos/{id}/ocultar',
  tags: ['Presupuestos'],
  summary:
    'Saca del listado de consultas un presupuesto Cancelado, sin borrarlo: sigue en su detalle, en el evento y en la cuenta (HU-22)',
  request: { params: esquemaIdParam },
  responses: {
    204: { description: 'Presupuesto oculto del listado (también si ya lo estaba)' },
    404: { description: 'No existe el presupuesto' },
    409: { description: 'El presupuesto no está Cancelado' },
    ...erroresDeSesion,
  },
});

registroOpenApi.registerPath({
  method: 'patch',
  path: '/presupuestos/{id}/seguimiento',
  tags: ['Presupuestos'],
  summary:
    'Tilda o destilda el aviso de recepción por WhatsApp y el envío formal del presupuesto en PDF. Sin aviso, la consulta se lista como «Nuevo»',
  request: {
    params: esquemaIdParam,
    body: { content: { 'application/json': { schema: esquemaSeguimientoConsulta } } },
  },
  responses: {
    200: { description: 'Consulta con su seguimiento actualizado', content: respuestaConsulta },
    400: { description: 'Datos inválidos o sin ningún cambio' },
    404: { description: 'No existe el presupuesto' },
    ...erroresDeSesion,
  },
});

registroOpenApi.registerPath({
  method: 'post',
  path: '/presupuestos/{id}/precios',
  tags: ['Presupuestos'],
  summary:
    'Recalcula con los precios de hoy un presupuesto que quedó con los anteriores (reinicia la vigencia) o mantiene los anteriores y saca el aviso',
  request: {
    params: esquemaIdParam,
    body: { content: { 'application/json': { schema: esquemaDecisionDePrecios } } },
  },
  responses: {
    200: { description: 'Consulta con los precios que quedaron', content: respuestaConsulta },
    400: { description: 'Datos inválidos' },
    404: { description: 'No existe el presupuesto' },
    422: { description: 'El presupuesto no está en consulta: con la seña los precios no cambian' },
    ...erroresDeSesion,
  },
});

export const rutasPresupuestos = Router();

// H1 de la auditoría de seguridad (OWASP A01): este POST estaba montado solo con validar(), sin
// autenticar ni autorizar, y cualquiera sin sesión podía crear Cliente + Evento + Presupuesto en
// la base. El cotizador es de cara al cliente —la web manda a /acceso antes de /cotizar— pero se
// deja abierto también al personal, que cotiza para un cliente que llama por teléfono.
rutasPresupuestos.post(
  '/',
  autenticar,
  autorizar('CLIENTE', ...ROLES_PERSONAL),
  limitadorEscrituras,
  validar({ body: esquemaCrearPresupuesto }),
  asincrono(crear),
);
// ADR 0008: la consulta social la manda el cliente desde su cuenta.
rutasPresupuestos.post(
  '/social',
  autenticar,
  autorizar('CLIENTE'),
  limitadorEscrituras,
  validar({ body: esquemaCrearConsultaSocial }),
  asincrono(crearSocial),
);
// Las consultas (HU-10 y HU-12) las gestiona el personal.
// Fuera de Configuración de negocio los cuatro roles del personal ven y hacen todo (HU-56,
// dominio.md «Roles»).
const personalDeConsultas = [autenticar, autorizar(...ROLES_PERSONAL)] as const;

rutasPresupuestos.post(
  '/manual',
  ...personalDeConsultas,
  limitadorEscrituras,
  validar({ body: esquemaCrearConsultaManual }),
  asincrono(crearManual),
);
rutasPresupuestos.post(
  '/para-evento/:eventoId',
  ...personalDeConsultas,
  limitadorEscrituras,
  validar({ params: esquemaEventoIdParam }),
  asincrono(crearDeEvento),
);
rutasPresupuestos.get(
  '/',
  ...personalDeConsultas,
  validar({ query: esquemaFiltrosPresupuestos }),
  asincrono(listar),
);
rutasPresupuestos.get(
  '/:id',
  ...personalDeConsultas,
  validar({ params: esquemaIdParam }),
  asincrono(obtener),
);
rutasPresupuestos.get(
  '/:id/choques',
  ...personalDeConsultas,
  validar({ params: esquemaIdParam, query: esquemaChoquesEnPantalla }),
  asincrono(obtenerChoques),
);
rutasPresupuestos.patch(
  '/:id',
  ...personalDeConsultas,
  validar({ params: esquemaIdParam, body: esquemaModificarPresupuesto }),
  asincrono(modificar),
);
rutasPresupuestos.post(
  '/:id/dar-de-baja',
  ...personalDeConsultas,
  validar({ params: esquemaIdParam }),
  asincrono(darDeBaja),
);
// Franco, 10/12/2026: el personal decide si aplica el cambio de precios del catálogo.
rutasPresupuestos.post(
  '/:id/precios',
  ...personalDeConsultas,
  limitadorEscrituras,
  validar({ params: esquemaIdParam, body: esquemaDecisionDePrecios }),
  asincrono(precios),
);
rutasPresupuestos.patch(
  '/:id/seguimiento',
  ...personalDeConsultas,
  validar({ params: esquemaIdParam, body: esquemaSeguimientoConsulta }),
  asincrono(seguimiento),
);
rutasPresupuestos.post(
  '/:id/ocultar',
  ...personalDeConsultas,
  validar({ params: esquemaIdParam }),
  asincrono(ocultar),
);
