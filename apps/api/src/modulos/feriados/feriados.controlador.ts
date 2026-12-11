import type { RespuestaExito } from '@confluens/shared';
import type { Request, Response } from 'express';

import { feriadosVigentes } from './feriados.servicio.js';

// Las fechas de los feriados y días puente del año anterior, el actual y el siguiente.
export async function listar(_req: Request, res: Response): Promise<void> {
  const cuerpo: RespuestaExito<string[]> = { data: await feriadosVigentes() };
  res.json(cuerpo);
}
