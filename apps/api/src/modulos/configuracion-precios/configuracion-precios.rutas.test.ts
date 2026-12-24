import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearApp } from '../../app.js';
import { Prisma } from '../../generated/prisma/client.js';
import { firmarToken, NOMBRE_COOKIE_SESION } from '../../lib/jwt.js';
import type * as ServicioPresupuestos from '../presupuestos/presupuestos.servicio.js';

// RN-10 / RN-13 con tramos (HU-34). La transacción falsa pasa un tx simbólico, para comprobar que
// los tramos, los servicios que pasan al general y el recálculo de HU-54 van en la misma.
const TX = { soy: 'tx' };
vi.mock('./configuracion-precios.repositorio.js', () => ({
  obtenerTramos: vi.fn(),
  reemplazarTramos: vi.fn(),
  pasarServiciosAlGeneral: vi.fn(),
  ultimaActualizacion: vi.fn(),
  enTransaccion: vi.fn((ejecutar: (tx: unknown) => unknown) => ejecutar(TX)),
}));
// El recálculo se prueba en presupuestos.recalculo.test.ts; acá alcanza con saber que se pidió.
vi.mock('../presupuestos/presupuestos.servicio.js', async (original) => ({
  ...(await original<typeof ServicioPresupuestos>()),
  marcarPreciosDesactualizados: vi.fn(),
}));
// El aumento del tarifario se prueba en incremento-mensual.trabajo.test.ts.
vi.mock('../../trabajos/incremento-mensual.trabajo.js', () => ({
  aplicarIncrementoMensual: vi.fn(),
}));

const repo = await import('./configuracion-precios.repositorio.js');
const obtenerTramosMock = vi.mocked(repo.obtenerTramos);
const reemplazarMock = vi.mocked(repo.reemplazarTramos);
const alGeneralMock = vi.mocked(repo.pasarServiciosAlGeneral);
const ultimaMock = vi.mocked(repo.ultimaActualizacion);
const { marcarPreciosDesactualizados } = await import('../presupuestos/presupuestos.servicio.js');
const recalcularMock = vi.mocked(marcarPreciosDesactualizados);
const { aplicarIncrementoMensual } = await import('../../trabajos/incremento-mensual.trabajo.js');
const aplicarMock = vi.mocked(aplicarIncrementoMensual);

const app = crearApp();

function cookieDe(rol: 'RESPONSABLE_EVENTOS' | 'CLIENTE') {
  return `${NOMBRE_COOKIE_SESION}=${firmarToken({ id: 1, email: 'alguien@confluens.test', rol })}`;
}

const CREADO = new Date('2026-11-30T15:00:00.000Z');
const fila = (id: number, desde: string, hasta: string | null, porcentaje: string) => ({
  id,
  desde: new Date(`${desde}T00:00:00.000Z`),
  hasta: hasta === null ? null : new Date(`${hasta}T00:00:00.000Z`),
  porcentaje: new Prisma.Decimal(porcentaje),
  creadoEn: CREADO,
});

const dosTramos = [
  { desde: '2026-12-01', hasta: '2027-02-28', porcentaje: '3' },
  { desde: '2027-03-01', hasta: null, porcentaje: '2.5' },
];

beforeEach(() => {
  vi.clearAllMocks();
  alGeneralMock.mockResolvedValue(0);
  aplicarMock.mockResolvedValue([]);
});

describe('GET /api/configuracion-precios (RN-13, HU-34)', () => {
  it('devuelve los tramos en orden; lo lee también el cliente, que proyecta en el cotizador', async () => {
    obtenerTramosMock.mockResolvedValue([
      fila(1, '2026-12-01', '2027-02-28', '3'),
      fila(2, '2027-03-01', null, '2.5'),
    ]);
    ultimaMock.mockResolvedValue(CREADO);

    const respuesta = await request(app)
      .get('/api/configuracion-precios')
      .set('Cookie', [cookieDe('CLIENTE')]);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data).toEqual({
      tramos: [
        { id: 1, desde: '2026-12-01', hasta: '2027-02-28', porcentaje: '3.00' },
        { id: 2, desde: '2027-03-01', hasta: null, porcentaje: '2.50' },
      ],
      actualizadoEn: '2026-11-30T15:00:00.000Z',
    });
  });

  it('sin tramos (una base armada a mano), un tramo de 0% sin fin', async () => {
    obtenerTramosMock.mockResolvedValue([]);
    ultimaMock.mockResolvedValue(null);

    const respuesta = await request(app)
      .get('/api/configuracion-precios')
      .set('Cookie', [cookieDe('RESPONSABLE_EVENTOS')]);

    expect(respuesta.body.data.tramos).toEqual([
      expect.objectContaining({ hasta: null, porcentaje: '0.00' }),
    ]);
  });

  it('exige sesión', async () => {
    const respuesta = await request(app).get('/api/configuracion-precios');

    expect(respuesta.status).toBe(401);
  });
});

describe('PUT /api/configuracion-precios (RN-10, HU-34)', () => {
  const guardar = (
    cuerpo: object,
    rol: 'RESPONSABLE_EVENTOS' | 'CLIENTE' = 'RESPONSABLE_EVENTOS',
  ) =>
    request(app)
      .put('/api/configuracion-precios')
      .set('Cookie', [cookieDe(rol)])
      .send(cuerpo);

  beforeEach(() => {
    reemplazarMock.mockResolvedValue([
      fila(5, '2026-12-01', '2027-02-28', '3'),
      fila(6, '2027-03-01', null, '2.5'),
    ]);
  });

  it('reemplaza los tramos y recalcula los presupuestos en consulta, en la misma transacción', async () => {
    const respuesta = await guardar({ tramos: dosTramos });

    expect(respuesta.status).toBe(200);
    expect(reemplazarMock).toHaveBeenCalledWith(dosTramos, TX);
    // HU-54: los Estimado de eventos EnConsulta, con los tramos nuevos.
    expect(recalcularMock).toHaveBeenCalledWith(
      [
        { desde: '2026-12-01', hasta: '2027-02-28', porcentaje: '3.00' },
        { desde: '2027-03-01', hasta: null, porcentaje: '2.50' },
      ],
      TX,
    );
    expect(respuesta.body.data.tramos).toHaveLength(2);
  });

  it('revisa el aumento de hoy al guardar; si falla, los tramos quedan guardados', async () => {
    aplicarMock.mockRejectedValue(new Error('sin base'));
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const respuesta = await guardar({ tramos: dosTramos });

    expect(respuesta.status).toBe(200);
    expect(aplicarMock).toHaveBeenCalledOnce();
    expect(registro).toHaveBeenCalled();
    registro.mockRestore();
  });

  it('pasa al general los servicios elegidos, en la misma transacción', async () => {
    await guardar({ tramos: dosTramos, serviciosAlGeneral: [3, 7] });

    expect(alGeneralMock).toHaveBeenCalledWith([3, 7], TX);
  });

  it.each([
    ['un hueco entre tramos', [{ ...dosTramos[0], hasta: '2027-02-27' }, dosTramos[1]]],
    ['dos tramos que se pisan', [{ ...dosTramos[0], hasta: '2027-03-05' }, dosTramos[1]]],
    ['un último tramo con fin', [dosTramos[0], { ...dosTramos[1], hasta: '2027-12-31' }]],
    ['un tramo del medio sin fin', [{ ...dosTramos[0], hasta: null }, dosTramos[1]]],
    ['un fin anterior al inicio', [{ desde: '2027-01-10', hasta: '2027-01-01', porcentaje: '3' }]],
    ['ningún tramo', []],
    ['un porcentaje de más de 100', [{ desde: '2026-12-01', hasta: null, porcentaje: '101' }]],
    ['un porcentaje con coma', [{ desde: '2026-12-01', hasta: null, porcentaje: '2,5' }]],
  ])('responde 400 con %s, sin guardar nada', async (_caso, tramos) => {
    const respuesta = await guardar({ tramos });

    expect(respuesta.status).toBe(400);
    expect(reemplazarMock).not.toHaveBeenCalled();
    expect(recalcularMock).not.toHaveBeenCalled();
    expect(aplicarMock).not.toHaveBeenCalled();
  });

  it('el cliente no lo puede cambiar', async () => {
    const respuesta = await guardar({ tramos: dosTramos }, 'CLIENTE');

    expect(respuesta.status).toBe(403);
  });
});
