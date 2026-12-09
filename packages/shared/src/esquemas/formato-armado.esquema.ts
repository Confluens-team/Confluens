import { z } from 'zod';

import { esquemaId } from './comunes.esquema.js';

// Formato de armado de la landing ("Cada salón, a la medida de tu evento"). Los cinco son fijos y
// solo se les cambia la foto. Es público: la landing lo lee sin sesión.
export const esquemaFormatoArmado = z.object({
  id: esquemaId,
  nombre: z.string(),
  orden: z.number().int(),
  fotoUrl: z.string().nullable(),
});
export type FormatoArmado = z.infer<typeof esquemaFormatoArmado>;

// Body de PATCH /formatos-armado/:id/foto. null quita la foto.
export const esquemaActualizarFotoFormato = z.object({
  fotoUrl: z.url('Ingresá una URL válida').nullable(),
});
export type ActualizarFotoFormato = z.infer<typeof esquemaActualizarFotoFormato>;
