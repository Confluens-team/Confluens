import { z } from 'zod';

import {
  esquemaFecha,
  esquemaFechaHora,
  esquemaId,
  esquemaImporte,
  vacioComoAusente,
} from './comunes.esquema.js';
import { esquemaEtiqueta } from './etiqueta.esquema.js';
import { esquemaTipoEvento, esquemaTipoEventoSocial } from './tipo-evento.esquema.js';

// Valores literales de la máquina de estados aprobada (docs/producto/dominio.md).
export const esquemaEstadoPresupuesto = z.enum(['Estimado', 'Confirmado', 'Cancelado', 'Expirado']);
export type EstadoPresupuesto = z.infer<typeof esquemaEstadoPresupuesto>;

// HU-10: el listado de consultas no muestra los Confirmado, que pasan a la agenda de eventos.
export const esquemaEstadoConsulta = esquemaEstadoPresupuesto.exclude(['Confirmado']);
export type EstadoConsulta = z.infer<typeof esquemaEstadoConsulta>;

export const esquemaPresupuesto = z.object({
  id: esquemaId,
  eventoId: esquemaId,
  estado: esquemaEstadoPresupuesto,
  fechaEmision: esquemaFechaHora,
  // 10 días desde la emisión o la última modificación (RN-08). Null: presupuesto sin armar de una
  // consulta social (ADR 0008).
  venceEn: esquemaFechaHora.nullable(),
  total: esquemaImporte,
  // Define la base de cobro de RN-01: con factura la seña se calcula sobre el total CON IVA, sin
  // factura sobre este total, que está sin IVA (RN-05).
  requiereFactura: z.boolean(),
  creadoEn: esquemaFechaHora,
  actualizadoEn: esquemaFechaHora,
});
export type Presupuesto = z.infer<typeof esquemaPresupuesto>;

// HU-10: una fila del listado de presupuestos del personal. `total` es sin IVA (RN-05), como se
// guarda; la web calcula el total con IVA para mostrarlo. El tipo de evento lo distingue con su
// color (ADR 0008).
export const esquemaPresupuestoListado = z.object({
  id: esquemaId,
  eventoId: esquemaId,
  estado: esquemaEstadoPresupuesto,
  fechaEmision: esquemaFechaHora,
  venceEn: esquemaFechaHora.nullable(),
  total: esquemaImporte,
  fechaEvento: esquemaFecha,
  // HU-50: el último día del evento. Igual a `fechaEvento` si dura un solo día.
  fechaFinEvento: esquemaFecha,
  tipo: esquemaTipoEvento,
  tipoSocial: esquemaTipoEventoSocial.nullable(),
  tipoSocialDetalle: z.string().nullable(),
  cliente: z.object({
    id: esquemaId,
    nombre: z.string(),
    apellido: z.string().nullable(),
    correo: z.string(),
    etiqueta: esquemaEtiqueta.nullable(),
  }),
  // Varios a la vez (ADR 0011); vacío en una consulta social que todavía no lo tiene.
  salones: z.array(z.object({ id: esquemaId, nombre: z.string() })),
  // Seguimiento con el cliente. Sin aviso de recepción, la consulta se lista como «Nuevo».
  avisoRecepcionEn: esquemaFechaHora.nullable(),
  envioFormalEn: esquemaFechaHora.nullable(),
  // Un recálculo automático cambió el total después de mandar el PDF: hay que reenviarlo (Franco,
  // 01/12/2026). Null: nada que reenviar.
  cambioTrasEnvioEn: esquemaFechaHora.nullable(),
  // Un cambio del catálogo lo dejó con los precios anteriores y el Responsable de Eventos todavía no
  // decidió si recalcular o mantenerlos (Franco, 10/12/2026). Null: nada que decidir.
  preciosDesactualizadosEn: esquemaFechaHora.nullable(),
});
export type PresupuestoListado = z.infer<typeof esquemaPresupuestoListado>;

// Filtros de GET /presupuestos (HU-10). Sin `estado` lista todos menos los Confirmado. `cliente`
// busca por nombre, apellido, correo o etiqueta; `desde` y `hasta` acotan la fecha del evento, inclusive. Un
// parámetro vacío (?cliente=) cuenta como ausente.
export const esquemaFiltrosPresupuestos = z
  .object({
    estado: z.preprocess(vacioComoAusente, esquemaEstadoConsulta.optional()),
    cliente: z.preprocess(vacioComoAusente, z.string().trim().max(100).optional()),
    desde: z.preprocess(vacioComoAusente, esquemaFecha.optional()),
    hasta: z.preprocess(vacioComoAusente, esquemaFecha.optional()),
  })
  .refine((filtros) => !filtros.desde || !filtros.hasta || filtros.desde <= filtros.hasta, {
    path: ['hasta'],
    message: 'La fecha hasta no puede ser anterior a la fecha desde',
  });
export type FiltrosPresupuestos = z.infer<typeof esquemaFiltrosPresupuestos>;

// Body de PATCH /presupuestos/:id/seguimiento: tilda (true) o destilda (false) el aviso de recepción
// por WhatsApp y el envío formal del presupuesto en PDF. Lo que no viene no cambia.
export const esquemaSeguimientoConsulta = z
  .object({
    avisoRecepcion: z.boolean().optional(),
    envioFormal: z.boolean().optional(),
  })
  .refine((cambios) => cambios.avisoRecepcion !== undefined || cambios.envioFormal !== undefined, {
    message: 'Indicá el aviso de recepción o el envío formal',
  });
export type SeguimientoConsulta = z.infer<typeof esquemaSeguimientoConsulta>;

// Body de POST /presupuestos/:id/precios (Franco, 10/12/2026): qué hace el Responsable de Eventos con
// un presupuesto que quedó con los precios anteriores. `recalcular` toma los de hoy (y reinicia la
// vigencia, RN-08); `mantener` conserva los anteriores y saca el aviso hasta el próximo cambio.
export const esquemaDecisionDePrecios = z.object({
  accion: z.enum(['recalcular', 'mantener'], 'Indicá si recalculás o mantenés los precios'),
});
export type DecisionDePrecios = z.infer<typeof esquemaDecisionDePrecios>;
