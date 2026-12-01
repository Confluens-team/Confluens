import { z } from 'zod';

import { esquemaFechaHora, esquemaId, esquemaImporte } from './comunes.esquema.js';
import { esquemaPorcentajeIncremento } from './configuracion-precios.esquema.js';

export const esquemaServicio = z.object({
  id: esquemaId,
  nombre: z.string().min(1),
  descripcion: z.string().min(1),
  unidadMedida: z.string().min(1),
  precio: esquemaImporte.nullable(), // null = "a cotizar": solo tercerizados (HU-11)
  porPersona: z.boolean(),
  tercerizado: z.boolean(), // suma al total; no recibe el incremento mensual (RN-10)
  admiteModalidad: z.boolean(), // RN-11: se puede pedir continuo o en mesa (hoy, los coffee breaks)
  activo: z.boolean(),
  categoria: z.string().nullable(), // agrupa el catálogo en la landing (HU-07)
  fotoUrl: z.url().nullable(),
  // HU-34 / RN-10: su porcentaje de incremento mensual, que reemplaza al general. null: el general.
  porcentajeIncremento: esquemaPorcentajeIncremento.nullable(),
  creadoEn: esquemaFechaHora,
  actualizadoEn: esquemaFechaHora,
});
export type Servicio = z.infer<typeof esquemaServicio>;

// Body de POST /servicios (HU-32): se omiten los campos que controla el servidor. "activo" nace
// siempre en true (no hay alta con un servicio ya inactivo) y no hay endpoint de baja en este
// sprint, así que tampoco es parte del contrato de creación. "categoria" y "fotoUrl" son contenido
// de la landing: los administra el Administrador del Sistema (HU-08), no el alta del catálogo, y
// nacen en null.
// Textos del catálogo con tope de largo (PO, 08/11/2026): sin él, un nombre de miles de caracteres
// entraba y rompía el listado. Los topes dejan mucha holgura sobre lo cargado (el nombre más largo del
// tarifario tiene 35 caracteres y la descripción más larga, 205).
const MAXIMO_NOMBRE_SERVICIO = 100;
const MAXIMO_DESCRIPCION_SERVICIO = 500;
const MAXIMO_UNIDAD_MEDIDA = 30;

const textoDeServicio = (faltante: string, maximo: number, nombreDelCampo: string) =>
  z
    .string(faltante)
    .trim()
    .min(1, faltante)
    .max(maximo, `${nombreDelCampo} admite hasta ${maximo} caracteres`);

const nombreDeServicio = textoDeServicio('Escribí el nombre', MAXIMO_NOMBRE_SERVICIO, 'El nombre');
const descripcionDeServicio = textoDeServicio(
  'Escribí la descripción',
  MAXIMO_DESCRIPCION_SERVICIO,
  'La descripción',
);
const unidadDeMedida = textoDeServicio(
  'Escribí la unidad de medida',
  MAXIMO_UNIDAD_MEDIDA,
  'La unidad de medida',
);

export const esquemaCrearServicio = esquemaServicio
  .omit({
    id: true,
    activo: true,
    categoria: true,
    fotoUrl: true,
    creadoEn: true,
    actualizadoEn: true,
  })
  // Sin el campo, el servicio no admite modalidad (RN-11).
  .extend({
    nombre: nombreDeServicio,
    descripcion: descripcionDeServicio,
    unidadMedida: unidadDeMedida,
    admiteModalidad: z.boolean().default(false),
    // HU-34: sin el campo, usa el porcentaje general.
    porcentajeIncremento: esquemaPorcentajeIncremento.nullable().default(null),
  })
  // HU-11: "a cotizar" (precio null) es solo para tercerizados (dominio.md).
  .refine((servicio) => servicio.precio !== null || servicio.tercerizado, {
    path: ['precio'],
    message: 'Solo un servicio tercerizado puede quedar a cotizar',
  });
export type CrearServicio = z.infer<typeof esquemaCrearServicio>;

// Body de PATCH /servicios/:id (HU-32 del Sprint 4, «Modificar servicio»). Viaja el estado completo
// de los datos que edita el Responsable de Eventos, igual que el PATCH del presupuesto: así el
// formulario manda lo que ve y no hace falta distinguir «no tocar» de «borrar». Quedan afuera
// `activo` (la baja es otra historia) y `fotoUrl` (es de la landing, HU-08). `categoria` sí entra:
// agrupa el catálogo y la historia la incluye; vacía queda en null.
//
// Que el nombre no sea de otro servicio lo controla la API (409): depende de lo que hay en la base.
export const esquemaModificarServicio = z
  .object({
    nombre: nombreDeServicio,
    descripcion: descripcionDeServicio,
    unidadMedida: unidadDeMedida,
    // RN-05: sin IVA. null = «a cotizar», solo para tercerizados (HU-11).
    precio: esquemaImporte.nullable(),
    porPersona: z.boolean(),
    tercerizado: z.boolean(),
    admiteModalidad: z.boolean(),
    categoria: z
      .string()
      .trim()
      .max(60, 'La categoría admite hasta 60 caracteres')
      .nullable()
      .transform((categoria) => categoria || null),
    // HU-34 / RN-10: el porcentaje propio, que reemplaza al general; null vuelve al general.
    porcentajeIncremento: esquemaPorcentajeIncremento.nullable().default(null),
  })
  .refine((servicio) => servicio.precio !== null || servicio.tercerizado, {
    path: ['precio'],
    message: 'Solo un servicio tercerizado puede quedar a cotizar',
  })
  .refine((servicio) => servicio.precio === null || Number(servicio.precio) > 0, {
    path: ['precio'],
    message: 'El precio tiene que ser mayor que cero',
  });
export type ModificarServicio = z.infer<typeof esquemaModificarServicio>;

// Forma que devuelve GET /api/servicios/publicos (HU-07). Mismo criterio que esquemaSalonPublico:
// el canal público describe la oferta gastronómica y nada más. Sin precio, sin unidad de medida ni
// porPersona (son datos de presupuestación) y sin tercerizado (es interno).
export const esquemaServicioPublico = z.object({
  id: esquemaId,
  nombre: z.string().min(1),
  descripcion: z.string().min(1),
  categoria: z.string().nullable(),
  fotoUrl: z.url().nullable(),
});
export type ServicioPublico = z.infer<typeof esquemaServicioPublico>;

// Body de PATCH /servicios/:id/landing (HU-08). El servicio solo expone la foto: a diferencia del
// salón, no se despublica de a uno — el catálogo público se filtra por "activo", que es el estado
// del servicio en el negocio y no una decisión de la landing.
export const esquemaActualizarLandingServicio = z.object({
  fotoUrl: z.url('Ingresá una URL válida').nullable(),
});
export type ActualizarLandingServicio = z.infer<typeof esquemaActualizarLandingServicio>;

// Body de PATCH /servicios/:id/estado (HU-35 del backlog): baja lógica (activo: false) o
// reactivación (activo: true), igual que las distribuciones y el personal. Dado de baja, el servicio
// deja de ofrecerse en el cotizador, el panel y la landing; los presupuestos que ya lo tienen lo
// conservan con su precio congelado (RN-03).
export const esquemaCambiarEstadoServicio = z.object({
  activo: z.boolean('Indicá si el servicio queda activo o dado de baja'),
});
export type CambiarEstadoServicio = z.infer<typeof esquemaCambiarEstadoServicio>;

// Filtro de GET /servicios. Sin parámetros devuelve solo los activos, que es lo que usan el
// cotizador y el panel al presupuestar; Servicios y precios pide también los dados de baja para
// poder reactivarlos (HU-35 del backlog). Al cliente se le ignora: nunca ve los dados de baja.
export const esquemaFiltrosServicios = z.object({
  incluirInactivos: z.stringbool().optional(),
});
export type FiltrosServicios = z.infer<typeof esquemaFiltrosServicios>;
