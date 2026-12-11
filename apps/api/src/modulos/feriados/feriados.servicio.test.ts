import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { feriadosDelAnio, feriadosVigentes, olvidarFeriados } from './feriados.servicio.js';

// fetch se reemplaza: los tests no salen a internet.
const fetchMock = vi.fn();

const respuesta = (cuerpo: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(cuerpo), { status }));

const ARGENTINA_DATOS_2026 = [
  { fecha: '2026-12-25', tipo: 'inamovible', nombre: 'Navidad' },
  { fecha: '2026-12-07', tipo: 'puente', nombre: 'Puente turístico no laborable' },
  { fecha: '2026-12-08', tipo: 'inamovible', nombre: 'Inmaculada Concepción' },
];
const NAGER_2026 = [
  { date: '2026-12-08', localName: 'Inmaculada Concepción' },
  { date: '2026-12-25', localName: 'Navidad' },
];

beforeEach(() => {
  olvidarFeriados();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('feriadosDelAnio', () => {
  it('lee ArgentinaDatos y devuelve las fechas ordenadas, puentes incluidos', async () => {
    fetchMock.mockImplementation(() => respuesta(ARGENTINA_DATOS_2026));

    expect(await feriadosDelAnio(2026)).toEqual(['2026-12-07', '2026-12-08', '2026-12-25']);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.argentinadatos.com/v1/feriados/2026');
  });

  it('si ArgentinaDatos falla usa Nager.Date', async () => {
    fetchMock
      .mockImplementationOnce(() => respuesta({ error: 'caído' }, 503))
      .mockImplementationOnce(() => respuesta(NAGER_2026));

    expect(await feriadosDelAnio(2026)).toEqual(['2026-12-08', '2026-12-25']);
    expect(fetchMock.mock.calls[1]![0]).toBe('https://date.nager.at/api/v3/PublicHolidays/2026/AR');
  });

  it('descarta las fechas con formato inválido', async () => {
    fetchMock.mockImplementation(() =>
      respuesta([{ fecha: '2026-12-25' }, { fecha: '25/12/2026' }, { fecha: null }, 'basura']),
    );

    expect(await feriadosDelAnio(2026)).toEqual(['2026-12-25']);
  });

  it('guarda lo leído un día: el segundo pedido no sale a internet', async () => {
    fetchMock.mockImplementation(() => respuesta(ARGENTINA_DATOS_2026));
    const ahora = Date.parse('2026-12-11T12:00:00Z');

    await feriadosDelAnio(2026, ahora);
    await feriadosDelAnio(2026, ahora + 60 * 60 * 1000);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await feriadosDelAnio(2026, ahora + 25 * 60 * 60 * 1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('si ninguna fuente responde devuelve una lista vacía: el plazo queda de lunes a viernes', async () => {
    fetchMock.mockRejectedValue(new Error('sin red'));

    expect(await feriadosDelAnio(2026)).toEqual([]);
  });

  it('si ninguna fuente responde al renovar, sigue con lo último que obtuvo', async () => {
    const ahora = Date.parse('2026-12-11T12:00:00Z');
    fetchMock.mockImplementationOnce(() => respuesta(ARGENTINA_DATOS_2026));
    await feriadosDelAnio(2026, ahora);

    fetchMock.mockRejectedValue(new Error('sin red'));
    expect(await feriadosDelAnio(2026, ahora + 25 * 60 * 60 * 1000)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-25',
    ]);
  });
});

describe('feriadosVigentes', () => {
  it('pide el año anterior, el actual y el siguiente según la hora de Córdoba', async () => {
    fetchMock.mockImplementation((url: string) => respuesta([{ fecha: `${url.slice(-4)}-01-01` }]));

    // 31/12/2026 a las 22 en Córdoba ya es 2027 en UTC: el año que manda es 2026.
    const fechas = await feriadosVigentes(new Date('2027-01-01T01:00:00Z'));

    expect(fechas).toEqual(['2025-01-01', '2026-01-01', '2027-01-01']);
  });
});
