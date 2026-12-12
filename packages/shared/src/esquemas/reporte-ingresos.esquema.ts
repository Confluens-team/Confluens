import { z } from 'zod';

import { esquemaFecha, esquemaId, esquemaImporte } from './comunes.esquema.js';
import { esquemaTipoEvento } from './tipo-evento.esquema.js';

// HU-21 del backlog: reporte de ingresos para el Gerente General y el Administrador del Sistema.
// Decisiones (29/11/2026, a confirmar con el PO en la Planning):
// - Cuenta los pagos por su fecha (Pago.fecha): es la plata que entró en el período. Los anulados no
//   suman. Los pagos de un evento cancelado sí, porque no se reintegran (RN-06).
// - Por salón, un pago suma entero en cada salón que ocupa el evento (en cualquiera de sus días):
//   un pago es del evento, no de un salón, y no se inventa un reparto. Por eso la suma por salón
//   puede superar el total. Un evento sin salón (consulta social sin armar) va a «Sin salón».
// - Los montos son lo que el cliente entregó: incluyen el IVA si el presupuesto requiere factura
//   (ver esquemaPago).

// Query de GET /reportes/ingresos y de su exportación. Las dos fechas incluyen el día.
export const esquemaFiltrosReporteIngresos = z
  .object({
    desde: esquemaFecha,
    hasta: esquemaFecha,
  })
  .refine((filtros) => filtros.desde <= filtros.hasta, {
    path: ['hasta'],
    message: 'La fecha hasta no puede ser anterior a la fecha desde',
  });
export type FiltrosReporteIngresos = z.infer<typeof esquemaFiltrosReporteIngresos>;

const esquemaSumaDeIngresos = z.object({
  total: esquemaImporte,
  cantidadPagos: z.number().int().nonnegative(),
});

export const esquemaIngresosPorTipo = esquemaSumaDeIngresos.extend({ tipo: esquemaTipoEvento });
export type IngresosPorTipo = z.infer<typeof esquemaIngresosPorTipo>;

// salonId null: «Sin salón».
export const esquemaIngresosPorSalon = esquemaSumaDeIngresos.extend({
  salonId: esquemaId.nullable(),
  salon: z.string(),
});
export type IngresosPorSalon = z.infer<typeof esquemaIngresosPorSalon>;

// Un pago del período, con lo que hace falta para leerlo y para el Excel.
export const esquemaPagoDelReporte = z.object({
  id: esquemaId,
  fecha: esquemaFecha,
  monto: esquemaImporte,
  medioPago: z.string(),
  eventoId: esquemaId,
  cliente: z.string(),
  tipoEvento: esquemaTipoEvento,
  salones: z.array(z.string()),
});
export type PagoDelReporte = z.infer<typeof esquemaPagoDelReporte>;

export const esquemaReporteIngresos = z.object({
  desde: esquemaFecha,
  hasta: esquemaFecha,
  ...esquemaSumaDeIngresos.shape,
  // Siempre los dos tipos, aunque uno no tenga pagos.
  porTipo: z.array(esquemaIngresosPorTipo),
  // De mayor a menor total; solo los salones con pagos en el período.
  porSalon: z.array(esquemaIngresosPorSalon),
  // Del más antiguo al más reciente.
  pagos: z.array(esquemaPagoDelReporte),
});
export type ReporteIngresos = z.infer<typeof esquemaReporteIngresos>;
