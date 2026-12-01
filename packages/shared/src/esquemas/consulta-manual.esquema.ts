import { z } from 'zod';

import { MAXIMO_DE_DIAS_DE_UN_EVENTO } from '../dominio/franja-de-dias.js';
import { esquemaId } from './comunes.esquema.js';
import {
  esquemaCrearConsultaSocial,
  esquemaDiaCotizado,
  exigirDiasSeguidos,
} from './crear-presupuesto.esquema.js';
import { esquemaCelular } from './telefono.esquema.js';
import { esquemaHoraEstimada } from './tipo-evento.esquema.js';

// Cliente nuevo que el personal da de alta al cargar una consulta a mano (dominio.md, «Alta de
// clientes por el personal»). Queda sin cuenta: si después se registra en la landing con el mismo
// correo, su cuenta se vincula a esta ficha. Mismas reglas que la corrección de datos (HU-17): el
// nombre también guarda razones sociales y el apellido es opcional. El celular, como en el
// registro (A2 del Sprint 6).
export const esquemaAltaClientePorPersonal = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, { error: 'Ingresá el nombre' })
    .max(100, { error: 'Usá hasta 100 caracteres' }),
  apellido: z.preprocess(
    (valor) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor),
    z.string().trim().max(100, { error: 'Usá hasta 100 caracteres' }).optional(),
  ),
  telefono: esquemaCelular,
  correo: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, { error: 'Ingresá el correo', abort: true })
    .max(254, { error: 'El email admite hasta 254 caracteres' })
    .pipe(z.email({ error: 'Ingresá un correo válido (por ejemplo: nombre@empresa.com)' })),
});
export type AltaClientePorPersonal = z.infer<typeof esquemaAltaClientePorPersonal>;

// A quién va la consulta: un cliente que ya existe, elegido en el buscador, o uno nuevo.
export const esquemaClienteDeConsulta = z.union([
  z.strictObject({ clienteId: esquemaId }),
  z.strictObject({ nuevo: esquemaAltaClientePorPersonal }),
]);
export type ClienteDeConsulta = z.infer<typeof esquemaClienteDeConsulta>;

// La consulta corporativa del personal: los días del cotizador por tarjetas (HU-50), cada uno con
// sus salones, personas, jornada, horario y servicios.
export const esquemaConsultaCorporativaManual = z
  .object({
    dias: z.array(esquemaDiaCotizado).min(1).max(MAXIMO_DE_DIAS_DE_UN_EVENTO),
    horaInicioEstimada: esquemaHoraEstimada.optional(),
  })
  .superRefine((datos, ctx) => exigirDiasSeguidos(datos.dias, ctx));
export type ConsultaCorporativaManual = z.infer<typeof esquemaConsultaCorporativaManual>;

// Contrato de POST /presupuestos/manual: el personal carga una consulta que le llegó por teléfono,
// WhatsApp o en persona. Es el mismo cotizador del cliente, con el cliente elegido o creado en el
// mismo formulario, y `consulta` es lo mismo que manda el cotizador:
// - Corporativo: los días; nace con el presupuesto Estimado armado y 10 días de vigencia.
// - Social: lo de POST /presupuestos/social; nace con el presupuesto sin armar (ADR 0008).
// No genera Solicitud ni toma una: no la pidió el cliente desde el canal público.
export const esquemaCrearConsultaManual = z
  .discriminatedUnion('tipo', [
    z.object({
      tipo: z.literal('Corporativo'),
      cliente: esquemaClienteDeConsulta,
      consulta: esquemaConsultaCorporativaManual,
    }),
    z.object({
      tipo: z.literal('Social'),
      cliente: esquemaClienteDeConsulta,
      consulta: esquemaCrearConsultaSocial,
    }),
  ])
  .superRefine((datos, ctx) => {
    if (datos.tipo === 'Social' && datos.consulta.solicitudId !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['consulta', 'solicitudId'],
        message: 'La consulta manual no toma una solicitud',
      });
    }
  });
export type CrearConsultaManual = z.infer<typeof esquemaCrearConsultaManual>;
