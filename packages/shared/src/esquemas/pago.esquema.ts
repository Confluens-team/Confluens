import { z } from 'zod';

import { esquemaFecha, esquemaFechaHora, esquemaId, esquemaImporte } from './comunes.esquema.js';
import { esquemaEstadoEvento } from './evento.esquema.js';

// Catálogo de medios de pago (RN-14). Baja lógica con `activo`: un medio dado de baja no se borra,
// para no romper los pagos históricos que lo referencian. Desde HU-53 todos los medios activos se
// usan en todos los cobros: las columnas `conFactura` y `sinFactura` siguen en la base, sin uso, y
// no viajan.
export const esquemaMedioPago = z.object({
  id: esquemaId,
  nombre: z.string(),
  activo: z.boolean(),
});
export type MedioPago = z.infer<typeof esquemaMedioPago>;

// Contrato de POST /medios-pago (HU-19). El nombre es único sin distinguir mayúsculas (lo controla
// el servicio). Desde HU-53 no se elige en qué cobros se usa: vale en todos. Lo completa el personal
// en el panel, así que los mensajes van en español.
export const esquemaCrearMedioPago = z.object({
  nombre: z
    .string('Escribí el nombre del medio de pago')
    .trim()
    .min(1, 'Escribí el nombre del medio de pago')
    .max(40, 'El nombre admite hasta 40 caracteres'),
});
export type CrearMedioPago = z.infer<typeof esquemaCrearMedioPago>;

// Body de PATCH /medios-pago/:id (HU-33 del Sprint 4). Desde HU-53 solo se modifica el nombre. Que no
// sea de otro medio lo controla la API (409).
export const esquemaModificarMedioPago = esquemaCrearMedioPago;
export type ModificarMedioPago = z.infer<typeof esquemaModificarMedioPago>;

// Body de PATCH /medios-pago/:id/estado (HU-39 del backlog): baja lógica (activo: false) o
// reactivación (activo: true), igual que los servicios y el personal. Dado de baja no se ofrece ni
// se acepta en un cobro nuevo; los pagos ya registrados lo siguen mostrando.
export const esquemaCambiarEstadoMedioPago = z.object({
  activo: z.boolean('Indicá si el medio de pago queda activo o dado de baja'),
});
export type CambiarEstadoMedioPago = z.infer<typeof esquemaCambiarEstadoMedioPago>;

// Filtro de GET /medios-pago. Sin parámetros devuelve solo los activos, que es lo que usa el
// formulario de cobro; el listado de HU-20 pide también los dados de baja.
export const esquemaFiltrosMediosPago = z.object({
  incluirInactivos: z.stringbool().optional(),
});
export type FiltrosMediosPago = z.infer<typeof esquemaFiltrosMediosPago>;

// OJO: a diferencia del resto de los importes del sistema, `monto` NO es un importe sin IVA
// (RN-05). Es la plata que el cliente entregó, y se mide contra la base de cobro de RN-01, que
// incluye el IVA cuando el presupuesto tiene requiereFactura.
export const esquemaPago = z.object({
  id: esquemaId,
  eventoId: esquemaId,
  fecha: esquemaFecha,
  monto: esquemaImporte,
  medioPagoId: esquemaId,
  medioPago: esquemaMedioPago,
  observacion: z.string().nullable(),
  creadoEn: esquemaFechaHora,
  // HU-35 del Sprint 4: un pago anulado sigue en la cuenta, pero no suma. Se guarda cuándo y quién lo
  // anuló (PO, 06/11/2026); los dos son null mientras el pago está vigente.
  anuladoEn: esquemaFechaHora.nullable(),
  anuladoPor: z.object({ id: esquemaId, email: z.email() }).nullable(),
});
export type Pago = z.infer<typeof esquemaPago>;

// Contrato de POST /eventos/:id/pagos (HU-14). El monto viaja como string para no perder precisión
// (Decimal(12,2) de Prisma); esquemaImporte ya acepta "0", así que hace falta exigir que sea > 0.
export const MONTO_MAXIMO_PAGO = 500_000_000;

export const esquemaCrearPago = z.object({
  // Sin tope de fecha: se puede cargar un pago de cualquier día (PO, 07/11/2026).
  fecha: esquemaFecha,
  // Tope de 500 millones por pago, para atajar un cero de más al tipear. Era de 100 millones; el PO
  // lo subió a 500 «por las dudas» (08/11/2026).
  monto: esquemaImporte
    .refine((valor) => Number(valor) > 0, 'El monto debe ser mayor a cero')
    .refine(
      (valor) => Number(valor) <= MONTO_MAXIMO_PAGO,
      'El monto no puede superar $500.000.000',
    ),
  medioPagoId: esquemaId,
  observacion: z.string().trim().min(1).max(500).optional(),
});
export type CrearPago = z.infer<typeof esquemaCrearPago>;

/**
 * Estado de cuenta del evento (HU-14 C2). Ninguno de estos valores se guarda: se calculan en cada
 * consulta a partir del presupuesto vigente y de la suma de los pagos (sprint-02.md:130).
 *
 * `baseDeCobro` es el total del presupuesto CON IVA si tiene requiereFactura, y el total tal cual
 * (sin IVA, RN-05) si no lo tiene. Es la resolución de S-08 para RN-01: el 20% de la seña se
 * calcula sobre esta base, no sobre el total del presupuesto.
 *
 * `excedente` (HU-52) es lo pagado de más cuando el total bajó: no cuenta para el saldo, la seña ni
 * el porcentaje, así lo que se agregue después se paga completo. `pagado` es todo lo que entró.
 *
 * `montoSena` es el 20% de la base redondeado al centavo hacia arriba: nadie entrega fracciones de
 * centavo, y redondear para abajo daría por cubierta una seña que la API todavía no considera
 * alcanzada. `senaAlcanzada` queda en true una vez reservado el evento aunque después suba el total
 * (RN-09): la seña no se vuelve a pedir.
 */
export const esquemaSaldoEvento = z.object({
  baseDeCobro: esquemaImporte,
  incluyeIva: z.boolean(),
  pagado: esquemaImporte,
  excedente: esquemaImporte,
  // Como esquemaImporte, pero con signo: es el único importe del sistema que puede ser negativo.
  saldo: z.string().regex(/^-?\d{1,10}(\.\d{1,2})?$/, 'Importe inválido'),
  porcentajeAbonado: z.number(),
  montoSena: esquemaImporte,
  senaAlcanzada: z.boolean(),
  // Si lo pagado hoy, sin los pagos anulados, llega al 20% de la base. A diferencia de
  // `senaAlcanzada`, no queda fijo al reservar: si una anulación (HU-35) deja lo pagado por debajo
  // de la seña, el evento sigue Reservado y la cuenta lo avisa (reunión 05/11/2026).
  cubreSena: z.boolean(),
});
export type SaldoEvento = z.infer<typeof esquemaSaldoEvento>;

// HU-13 C6: los eventos EnConsulta que pisan la franja que este evento acaba de tomar. NO se
// cancelan ni se tocan (dominio.md:30, Cancelado es siempre manual): se informan para que el
// Responsable de Eventos los gestione.
export const esquemaConsultaEnConflicto = z.object({
  id: esquemaId,
  inicio: esquemaFechaHora.nullable(),
  fin: esquemaFechaHora.nullable(),
  cliente: z.object({ id: esquemaId, nombre: z.string(), apellido: z.string().nullable() }),
});
export type ConsultaEnConflicto = z.infer<typeof esquemaConsultaEnConflicto>;

// Respuesta de POST /eventos/:id/pagos. `reservoElSalon` avisa que este pago fue el que cruzó el
// 20% y disparó la confirmación del presupuesto (HU-13), para que la UI muestre el aviso.
export const esquemaResultadoPago = z.object({
  pago: esquemaPago,
  saldo: esquemaSaldoEvento,
  estadoEvento: esquemaEstadoEvento,
  reservoElSalon: z.boolean(),
  consultasEnConflicto: z.array(esquemaConsultaEnConflicto),
});
export type ResultadoPago = z.infer<typeof esquemaResultadoPago>;

// Respuesta de POST /eventos/:id/pagos/:pagoId/anular (HU-35 del Sprint 4): el pago ya anulado, el
// saldo sin él y el estado del evento, que vuelve de Cobrado a Reservado si lo pagado no llega al
// total. Si queda por debajo de la seña sigue Reservado y `saldo.cubreSena` lo avisa.
export const esquemaResultadoAnulacion = z.object({
  pago: esquemaPago,
  saldo: esquemaSaldoEvento,
  estadoEvento: esquemaEstadoEvento,
});
export type ResultadoAnulacion = z.infer<typeof esquemaResultadoAnulacion>;

// Un pago dentro del estado de cuenta (HU-21), con los dos hitos que puede haber disparado: el que
// completó la seña y reservó el salón (HU-13) y el que completó el total y dejó el evento Cobrado.
// Un mismo pago puede tener los dos.
export const esquemaPagoDeCuenta = esquemaPago.extend({
  completaSena: z.boolean(),
  completaPago: z.boolean(),
});
export type PagoDeCuenta = z.infer<typeof esquemaPagoDeCuenta>;

// Respuesta de GET /eventos/:id/pagos: el historial más el saldo actualizado (HU-14 C2, HU-21).
export const esquemaCuentaEvento = z.object({
  pagos: z.array(esquemaPagoDeCuenta),
  saldo: esquemaSaldoEvento,
});
export type CuentaEvento = z.infer<typeof esquemaCuentaEvento>;
