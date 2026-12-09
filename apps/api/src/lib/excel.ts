import { ZONA_HORARIA_EVENTOS } from '@confluens/shared';
import writeXlsxFile, { type Cell } from 'write-excel-file/node';

// Las exportaciones del panel (auditoría y reporte de ingresos) salen en Excel y no en CSV
// (pruebas manuales, 08/12/2026): el CSV obligaba a importarlo y Excel no siempre respetaba los
// acentos ni las comas. Los servicios arman la tabla (fácil de testear) y el controlador la
// convierte en el archivo con libroExcel.

export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type CeldaExcel = Cell;

export type ColumnaExcel = {
  titulo: string;
  // En caracteres, como lo mide Excel.
  ancho: number;
};

export type TablaExcel = {
  hoja: string;
  columnas: ColumnaExcel[];
  filas: CeldaExcel[][];
};

/** El .xlsx de una tabla: encabezado en negrita, fijo al bajar, y el ancho de cada columna. */
export async function libroExcel({ hoja, columnas, filas }: TablaExcel): Promise<Buffer> {
  const encabezado: CeldaExcel[] = columnas.map((columna) => ({
    value: columna.titulo,
    fontWeight: 'bold',
    backgroundColor: '#F1E9DC',
  }));
  return writeXlsxFile([encabezado, ...filas], {
    sheet: hoja,
    columns: columnas.map((columna) => ({ width: columna.ancho })),
    stickyRowsCount: 1,
  }).toBuffer();
}

const FORMATO_FECHA_HORA = new Intl.DateTimeFormat('es-AR', {
  timeZone: ZONA_HORARIA_EVENTOS,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Un instante ISO como se lee en Córdoba: 08/12/2026 18:30. Excel no guarda la zona horaria. */
export function fechaHoraLegible(iso: string): string {
  return FORMATO_FECHA_HORA.format(new Date(iso)).replace(',', '');
}

/** Una fecha AAAA-MM-DD como DD/MM/AAAA, sin pasar por Date para no correrla de día. */
export function fechaLegible(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-');
  return `${dia}/${mes}/${anio}`;
}
