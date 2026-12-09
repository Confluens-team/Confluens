import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearApp } from '../../app.js';
import { Decimal } from '../../generated/prisma/internal/prismaNamespace.js';
import { firmarToken, NOMBRE_COOKIE_SESION } from '../../lib/jwt.js';

// Se mockea el repositorio: se ejercita la cadena real rutas → controlador → servicio sin Postgres.
vi.mock('./reportes.repositorio.js', () => ({ listarPagosDelPeriodo: vi.fn() }));

const { listarPagosDelPeriodo } = await import('./reportes.repositorio.js');
const listarPagosDelPeriodoMock = vi.mocked(listarPagosDelPeriodo);

const app = crearApp();

const cookieDe = (rol: string) =>
  `${NOMBRE_COOKIE_SESION}=${firmarToken({ id: 1, email: 'p@confluens.test', rol: rol as 'GERENTE_GENERAL' })}`;

const pagoDb = {
  id: 1,
  fecha: new Date('2026-11-10T00:00:00.000Z'),
  monto: new Decimal('30000'),
  medioPago: { nombre: 'Efectivo' },
  evento: {
    id: 20,
    tipo: 'Corporativo' as const,
    cliente: { nombre: 'Agustina', apellido: 'Herrera' },
    salones: [{ salon: { id: 2, nombre: 'Salón Pucará' } }],
  },
};

const PERIODO = '?desde=2026-11-01&hasta=2026-11-30';

beforeEach(() => {
  listarPagosDelPeriodoMock.mockReset();
  listarPagosDelPeriodoMock.mockResolvedValue([pagoDb]);
});

describe('GET /api/reportes/ingresos (HU-21 del backlog)', () => {
  it('responde 200 con el total, los grupos y el detalle del período', async () => {
    const respuesta = await request(app)
      .get(`/api/reportes/ingresos${PERIODO}`)
      .set('Cookie', [cookieDe('GERENTE_GENERAL')]);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data).toMatchObject({
      desde: '2026-11-01',
      hasta: '2026-11-30',
      total: '30000.00',
      cantidadPagos: 1,
      porSalon: [{ salonId: 2, salon: 'Salón Pucará', total: '30000.00', cantidadPagos: 1 }],
    });
    expect(listarPagosDelPeriodoMock).toHaveBeenCalledWith('2026-11-01', '2026-11-30');
  });

  it('un período de un solo día es válido', async () => {
    const respuesta = await request(app)
      .get('/api/reportes/ingresos?desde=2026-11-10&hasta=2026-11-10')
      .set('Cookie', [cookieDe('ADMINISTRADOR_SISTEMA')]);

    expect(respuesta.status).toBe(200);
  });

  it('con hasta anterior a desde responde 400 sobre hasta, sin consultar', async () => {
    const respuesta = await request(app)
      .get('/api/reportes/ingresos?desde=2026-11-30&hasta=2026-11-01')
      .set('Cookie', [cookieDe('GERENTE_GENERAL')]);

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
    expect(respuesta.body.error.details).toEqual([
      { campo: 'hasta', mensaje: 'La fecha hasta no puede ser anterior a la fecha desde' },
    ]);
    expect(listarPagosDelPeriodoMock).not.toHaveBeenCalled();
  });

  it('sin fechas o con una fecha inválida responde 400', async () => {
    const sinFechas = await request(app)
      .get('/api/reportes/ingresos')
      .set('Cookie', [cookieDe('GERENTE_GENERAL')]);
    const invalida = await request(app)
      .get('/api/reportes/ingresos?desde=2026-02-30&hasta=2026-03-01')
      .set('Cookie', [cookieDe('GERENTE_GENERAL')]);

    expect(sinFechas.status).toBe(400);
    expect(invalida.status).toBe(400);
    expect(listarPagosDelPeriodoMock).not.toHaveBeenCalled();
  });

  it.each([
    ['GERENTE_GENERAL', 200],
    ['ADMINISTRADOR_SISTEMA', 200],
    ['RESPONSABLE_EVENTOS', 403],
    ['RESPONSABLE_FINANZAS', 403],
    ['CLIENTE', 403],
  ] as const)('con el rol %s responde %i', async (rol, status) => {
    const respuesta = await request(app)
      .get(`/api/reportes/ingresos${PERIODO}`)
      .set('Cookie', [cookieDe(rol)]);

    expect(respuesta.status).toBe(status);
  });

  it('sin sesión responde 401 y no consulta', async () => {
    const respuesta = await request(app).get(`/api/reportes/ingresos${PERIODO}`);

    expect(respuesta.status).toBe(401);
    expect(listarPagosDelPeriodoMock).not.toHaveBeenCalled();
  });
});

describe('GET /api/reportes/ingresos/exportar (HU-21 del backlog)', () => {
  it('descarga el Excel con el período en el nombre del archivo', async () => {
    const respuesta = await request(app)
      .get(`/api/reportes/ingresos/exportar${PERIODO}`)
      .set('Cookie', [cookieDe('GERENTE_GENERAL')])
      .buffer(true)
      .parse((res, listo) => {
        const partes: Buffer[] = [];
        res.on('data', (parte: Buffer) => partes.push(parte));
        res.on('end', () => listo(null, Buffer.concat(partes)));
      });

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(respuesta.headers['content-disposition']).toContain(
      'ingresos-2026-11-01-a-2026-11-30.xlsx',
    );
    expect((respuesta.body as Buffer).subarray(0, 2).toString()).toBe('PK');
  });

  it('el RE y el RF no pueden exportar: 403', async () => {
    for (const rol of ['RESPONSABLE_EVENTOS', 'RESPONSABLE_FINANZAS']) {
      const respuesta = await request(app)
        .get(`/api/reportes/ingresos/exportar${PERIODO}`)
        .set('Cookie', [cookieDe(rol)]);
      expect(respuesta.status, rol).toBe(403);
    }
    expect(listarPagosDelPeriodoMock).not.toHaveBeenCalled();
  });
});
