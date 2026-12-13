import { describe, expect, it } from 'vitest';

import { consultasParaAvisar, esConsultaNueva } from './consultas-nuevas';

const consulta = (
  id: number,
  avisoRecepcionEn: string | null = null,
  estado: 'Estimado' | 'Cancelado' = 'Estimado',
) => ({ id, avisoRecepcionEn, estado });

describe('esConsultaNueva', () => {
  it('es nueva mientras no se le avisó al cliente y no está cancelada', () => {
    expect(esConsultaNueva(consulta(1))).toBe(true);
    expect(esConsultaNueva(consulta(1, '2026-12-13T10:00:00.000Z'))).toBe(false);
    expect(esConsultaNueva(consulta(1, null, 'Cancelado'))).toBe(false);
  });
});

describe('consultasParaAvisar', () => {
  it('la primera vez no avisa de las que ya estaban: las toma como avisadas', () => {
    expect(consultasParaAvisar([consulta(1), consulta(2)], null)).toEqual({
      aAvisar: [],
      avisadas: [1, 2],
    });
  });

  it('avisa solo de las nuevas que todavía no se avisaron', () => {
    const resultado = consultasParaAvisar([consulta(3), consulta(1), consulta(2)], [1, 2]);

    expect(resultado.aAvisar.map((c) => c.id)).toEqual([3]);
    expect(resultado.avisadas).toEqual([3, 1, 2]);
  });

  it('no avisa de las que ya dejaron de ser nuevas y las saca de la lista guardada', () => {
    const resultado = consultasParaAvisar(
      [consulta(1, '2026-12-13T10:00:00.000Z'), consulta(2, null, 'Cancelado'), consulta(4)],
      [1, 2],
    );

    expect(resultado.aAvisar.map((c) => c.id)).toEqual([4]);
    expect(resultado.avisadas).toEqual([4]);
  });
});
