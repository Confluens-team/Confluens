import type { FiltrosReporteIngresos, ReporteIngresos, RespuestaExito } from '@confluens/shared';
import type { Request, Response } from 'express';

import { exportarReporteIngresos, generarReporteIngresos } from './reportes.servicio.js';

// req.query ya validado por validar({ query: esquemaFiltrosReporteIngresos }) en reportes.rutas.ts.

export async function ingresos(req: Request, res: Response): Promise<void> {
  const filtros = req.query as unknown as FiltrosReporteIngresos;
  const cuerpo: RespuestaExito<ReporteIngresos> = { data: await generarReporteIngresos(filtros) };
  res.json(cuerpo);
}

export async function exportarIngresos(req: Request, res: Response): Promise<void> {
  const filtros = req.query as unknown as FiltrosReporteIngresos;
  const csv = await exportarReporteIngresos(filtros);
  res
    .status(200)
    .type('text/csv; charset=utf-8')
    .attachment(`ingresos-${filtros.desde}-a-${filtros.hasta}.csv`)
    // BOM: así Excel abre los acentos bien (igual que la auditoría).
    .send(`\uFEFF${csv}`);
}
