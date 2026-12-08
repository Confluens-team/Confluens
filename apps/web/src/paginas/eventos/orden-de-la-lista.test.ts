import { describe, expect, it } from 'vitest';

import { ordenarParaLaLista } from './orden-de-la-lista';

const evento = (id: number, fecha: string, fechaFin = fecha, inicio: string | null = null) => ({
  id,
  fecha,
  fechaFin,
  inicio,
});

describe('pestaña Eventos: orden de la lista', () => {
  const hoy = '2026-12-08';

  it('primero los próximos, del más cercano al más lejano', () => {
    const { proximos } = ordenarParaLaLista(
      [evento(1, '2027-02-15'), evento(2, '2026-12-08'), evento(3, '2026-12-20')],
      hoy,
    );
    expect(proximos.map((e) => e.id)).toEqual([2, 3, 1]);
  });

  it('los que ya pasaron van aparte, del más reciente al más viejo', () => {
    const { proximos, pasados } = ordenarParaLaLista(
      [evento(1, '2026-10-01'), evento(2, '2026-12-07'), evento(3, '2026-11-15')],
      hoy,
    );
    expect(proximos).toEqual([]);
    expect(pasados.map((e) => e.id)).toEqual([2, 3, 1]);
  });

  it('un evento de varios días en curso cuenta como próximo', () => {
    const { proximos } = ordenarParaLaLista([evento(1, '2026-12-06', '2026-12-10')], hoy);
    expect(proximos.map((e) => e.id)).toEqual([1]);
  });

  it('el mismo día se ordena por hora de inicio', () => {
    const { proximos } = ordenarParaLaLista(
      [
        evento(1, '2026-12-10', '2026-12-10', '2026-12-10T20:00:00.000Z'),
        evento(2, '2026-12-10', '2026-12-10', '2026-12-10T12:00:00.000Z'),
      ],
      hoy,
    );
    expect(proximos.map((e) => e.id)).toEqual([2, 1]);
  });
});
