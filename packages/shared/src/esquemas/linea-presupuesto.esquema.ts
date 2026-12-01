import { z } from 'zod';

import { MODALIDADES_SERVICIO } from '../dominio/precios.js';
import { esquemaId, esquemaImporte } from './comunes.esquema.js';
import { esquemaHoraEstimada } from './tipo-evento.esquema.js';

// HU-51: la observación de un servicio propio del evento, para saber a qué corresponde. No lleva
// importes (dominio.md, «Servicio propio de un evento»): el precio va en la línea. Se rechaza un
// signo $ seguido de un número, que es como se escribe un importe; los números sueltos (una
// cantidad, un horario) sí se aceptan. Vacía cuenta como ausente.
export const MAXIMO_OBSERVACION_LINEA = 300;
export const esquemaObservacionLinea = z.preprocess(
  (valor) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor),
  z
    .string()
    .trim()
    .max(MAXIMO_OBSERVACION_LINEA, `Usá hasta ${MAXIMO_OBSERVACION_LINEA} caracteres`)
    .refine((texto) => !/\$\s*\d/.test(texto), {
      message: 'La observación no lleva importes: el precio va en la línea',
    })
    .optional(),
);

// RN-11: normal, continuo en salón (+20%) o en mesas con mozo (+30%). Una sola por línea (S-09).
export const esquemaModalidadServicio = z.enum(MODALIDADES_SERVICIO);

// precioUnitario queda congelado al emitir. La línea del salón tiene servicioId null. Una línea
// aCotizar (tercerizado sin precio, HU-11) va con precio y subtotal en 0 y no suma al total.
export const esquemaLineaPresupuesto = z.object({
  id: esquemaId,
  presupuestoId: esquemaId,
  servicioId: esquemaId.nullable(),
  // El salón cuyo alquiler cobra la línea. Las de servicio tienen servicioId; los adicionales
  // escritos a mano no tienen ninguno de los dos.
  salonId: esquemaId.nullable(),
  descripcion: z.string().min(1),
  cantidad: z.number().int().positive(),
  precioUnitario: esquemaImporte,
  subtotal: esquemaImporte,
  // RN-11: precioUnitario es precioBase con el recargo de la modalidad. El salón y los adicionales
  // van siempre Normal y sin precioBase.
  modalidad: esquemaModalidadServicio,
  precioBase: esquemaImporte.nullable(),
  aCotizar: z.boolean(),
  // "HH:mm" dentro del horario del evento, o null si no se pidió una hora. La línea del salón
  // nunca la lleva: su horario es el del evento.
  horaEstimada: esquemaHoraEstimada.nullable(),
  // HU-51: la observación de un servicio propio del evento; null en el resto de las líneas.
  observacion: z.string().nullable(),
});
export type LineaPresupuesto = z.infer<typeof esquemaLineaPresupuesto>;
