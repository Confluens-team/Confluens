import type { ActualizarFotoFormato, FormatoArmado, RespuestaExito } from '@confluens/shared';
import type { Request, Response } from 'express';

import { actualizarFotoFormato, listarFormatosArmado } from './formatos-armado.servicio.js';

// Sin autenticar: la landing lo muestra a cualquiera.
export async function listar(_req: Request, res: Response): Promise<void> {
  const cuerpo: RespuestaExito<FormatoArmado[]> = { data: await listarFormatosArmado() };
  res.json(cuerpo);
}

// El usuario que audita sale de la sesión, nunca del body (ver servicios.controlador.ts).
export async function actualizarFoto(req: Request, res: Response): Promise<void> {
  const id = Number(req.params['id']);
  const { fotoUrl } = req.body as ActualizarFotoFormato;
  const formato = await actualizarFotoFormato(id, fotoUrl, req.usuario!.id);
  const cuerpo: RespuestaExito<FormatoArmado> = { data: formato };
  res.json(cuerpo);
}
