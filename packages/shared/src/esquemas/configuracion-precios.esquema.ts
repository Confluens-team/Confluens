import { z } from 'zod';

import { sumarDias } from '../dominio/franja-de-dias.js';
import { esquemaFecha, esquemaFechaHora, esquemaId } from './comunes.esquema.js';

// RN-10 / RN-13: un porcentaje de incremento mensual, el de un tramo o el propio de un servicio
// (HU-34). Viaja como string, como los importes (Decimal(5,2)).
export const esquemaPorcentajeIncremento = z
  .string()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, 'Ingresá un porcentaje con hasta dos decimales')
  .refine((valor) => Number(valor) <= 100, 'El porcentaje no puede superar el 100%');

// HU-34: un tramo del porcentaje general. `hasta` null: el último, que no termina.
export const esquemaTramoIncremento = z.object({
  id: esquemaId,
  desde: esquemaFecha,
  hasta: esquemaFecha.nullable(),
  porcentaje: esquemaPorcentajeIncremento,
});
export type TramoIncremento = z.infer<typeof esquemaTramoIncremento>;

// Respuesta de GET /configuracion-precios: los tramos en orden. Siempre hay al menos uno.
export const esquemaConfiguracionPrecios = z.object({
  tramos: z.array(esquemaTramoIncremento).min(1),
  // La última vez que se cambiaron los tramos (null si nunca, desde la migración).
  actualizadoEn: esquemaFechaHora.nullable(),
});
export type ConfiguracionPrecios = z.infer<typeof esquemaConfiguracionPrecios>;

export const MAXIMO_TRAMOS_INCREMENTO = 24;

// Body de PUT /configuracion-precios (HU-34): la lista entera de tramos, en orden. Son consecutivos
// (RN-10): el inicio de cada uno es el día siguiente al fin del anterior, y solo el último no tiene
// fin. La pantalla completa los inicios sola; acá se controla que lleguen bien.
// `serviciosAlGeneral`: los servicios con porcentaje propio que pasan a usar el general (RN-10: al
// cambiar el general, se elige en cada uno si lo conserva o pasa al general).
export const esquemaActualizarConfiguracionPrecios = z
  .object({
    tramos: z
      .array(
        z.object({
          desde: esquemaFecha,
          hasta: esquemaFecha.nullable(),
          porcentaje: esquemaPorcentajeIncremento,
        }),
      )
      .min(1, 'Cargá al menos un tramo')
      .max(MAXIMO_TRAMOS_INCREMENTO, `Hasta ${MAXIMO_TRAMOS_INCREMENTO} tramos`),
    serviciosAlGeneral: z.array(esquemaId).default([]),
  })
  .superRefine(({ tramos }, ctx) => {
    tramos.forEach((tramo, i) => {
      const ultimo = i === tramos.length - 1;
      if (ultimo && tramo.hasta !== null) {
        ctx.addIssue({
          code: 'custom',
          path: ['tramos', i, 'hasta'],
          message: 'El último tramo no tiene fin',
        });
      }
      if (!ultimo && tramo.hasta === null) {
        ctx.addIssue({
          code: 'custom',
          path: ['tramos', i, 'hasta'],
          message: 'Indicá hasta cuándo va este tramo',
        });
      }
      if (tramo.hasta !== null && tramo.hasta < tramo.desde) {
        ctx.addIssue({
          code: 'custom',
          path: ['tramos', i, 'hasta'],
          message: 'El fin no puede ser anterior al inicio',
        });
      }
      const anterior = tramos[i - 1];
      if (anterior?.hasta && tramo.desde !== sumarDias(anterior.hasta, 1)) {
        ctx.addIssue({
          code: 'custom',
          path: ['tramos', i, 'desde'],
          message: 'Cada tramo empieza el día siguiente al fin del anterior',
        });
      }
    });
  });
export type ActualizarConfiguracionPrecios = z.infer<typeof esquemaActualizarConfiguracionPrecios>;
