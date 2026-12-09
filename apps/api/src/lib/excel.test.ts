import { describe, expect, it } from 'vitest';

import { fechaHoraLegible, fechaLegible, libroExcel } from './excel.js';

describe('excel', () => {
  it('muestra los instantes en la hora de Córdoba', () => {
    expect(fechaHoraLegible('2026-12-08T21:30:00.000Z')).toBe('08/12/2026 18:30');
  });

  it('da vuelta las fechas sin correrlas de día', () => {
    expect(fechaLegible('2026-11-01')).toBe('01/11/2026');
  });

  it('arma un .xlsx (un zip)', async () => {
    const archivo = await libroExcel({
      hoja: 'Prueba',
      columnas: [{ titulo: 'Nombre', ancho: 10 }],
      filas: [['Pucará']],
    });
    expect(archivo.subarray(0, 2).toString()).toBe('PK');
  });
});
