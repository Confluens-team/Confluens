import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearApp } from '../../app.js';
import { firmarToken, NOMBRE_COOKIE_SESION } from '../../lib/jwt.js';
import * as repo from './presupuestos.repositorio.js';
import { obtenerChoquesDeConsulta } from './presupuestos.servicio.js';

// El aviso preventivo de choques de una consulta (HU-50) y, desde A5 del Sprint 6, con los salones
// que el personal tiene en pantalla: un salón recién agregado avisa antes de guardar.

vi.mock('./presupuestos.repositorio.js', () => ({
  buscarPresupuestoDetallado: vi.fn(),
  buscarSalonesOcupadosPorDia: vi.fn(),
}));

const buscarPresupuesto = vi.mocked(repo.buscarPresupuestoDetallado);
const buscarOcupados = vi.mocked(repo.buscarSalonesOcupadosPorDia);

// Lo justo del presupuesto que mira el aviso: el evento, su estado y los salones guardados por día.
function consulta(estado: 'EnConsulta' | 'Reservado' = 'EnConsulta') {
  return {
    id: 30,
    eventoId: 20,
    evento: {
      estado,
      dias: [
        { fecha: new Date('2040-04-30'), salones: [{ salon: { id: 5 } }] },
        { fecha: new Date('2040-05-01'), salones: [] },
      ],
    },
  } as unknown as Awaited<ReturnType<typeof repo.buscarPresupuestoDetallado>>;
}

const choque = {
  fecha: '2040-05-01',
  salon: { id: 6, nombre: 'Pucará' },
  evento: { id: 8, estado: 'Reservado' as const, cliente: 'Ana', inicio: null, fin: null },
};

beforeEach(() => {
  vi.clearAllMocks();
  buscarPresupuesto.mockResolvedValue(consulta());
  buscarOcupados.mockResolvedValue([]);
});

describe('obtenerChoquesDeConsulta', () => {
  it('sin salones en pantalla, usa los guardados', async () => {
    await obtenerChoquesDeConsulta(30);
    expect(buscarOcupados).toHaveBeenCalledWith({
      eventoId: 20,
      dias: [
        { fecha: '2040-04-30', salonIds: [5] },
        { fecha: '2040-05-01', salonIds: [] },
      ],
    });
  });

  it('con los salones de pantalla, avisa por un salón agregado y todavía sin guardar', async () => {
    buscarOcupados.mockResolvedValue([choque]);
    const enPantalla = [
      { fecha: '2040-04-30', salonIds: [5] },
      { fecha: '2040-05-01', salonIds: [6] },
    ];
    const resultado = await obtenerChoquesDeConsulta(30, enPantalla);

    expect(buscarOcupados).toHaveBeenCalledWith({ eventoId: 20, dias: enPantalla });
    expect(resultado).toEqual({ dias: 2, choques: [choque] });
  });

  it('una consulta que ya no está en curso no avisa nada', async () => {
    buscarPresupuesto.mockResolvedValue(consulta('Reservado'));
    expect(await obtenerChoquesDeConsulta(30, [{ fecha: '2040-04-30', salonIds: [6] }])).toEqual({
      dias: 1,
      choques: [],
    });
    expect(buscarOcupados).not.toHaveBeenCalled();
  });
});

describe('GET /presupuestos/:id/choques', () => {
  const app = crearApp();
  const cookie = `${NOMBRE_COOKIE_SESION}=${firmarToken({ id: 1, email: 're@confluens.test', rol: 'RESPONSABLE_EVENTOS' })}`;
  const pedir = (query: string) =>
    request(app).get(`/api/presupuestos/30/choques${query}`).set('Cookie', [cookie]);

  it('lee cada día de pantalla, también uno sin salones', async () => {
    const respuesta = await pedir('?dia=2040-04-30:5,6&dia=2040-05-01:');
    expect(respuesta.status).toBe(200);
    expect(buscarOcupados).toHaveBeenCalledWith({
      eventoId: 20,
      dias: [
        { fecha: '2040-04-30', salonIds: [5, 6] },
        { fecha: '2040-05-01', salonIds: [] },
      ],
    });
  });

  it('un solo día también llega como lista', async () => {
    await pedir('?dia=2040-04-30:6');
    expect(buscarOcupados).toHaveBeenCalledWith({
      eventoId: 20,
      dias: [{ fecha: '2040-04-30', salonIds: [6] }],
    });
  });

  it.each([
    '?dia=30/04/2040:5',
    '?dia=2040-04-30:5,x',
    '?dia=2040-02-31:5',
    '?dia=2040-04-30:1,2,3,4,5,6',
  ])('rechaza %s con 400', async (query) => {
    const respuesta = await pedir(query);
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
    expect(buscarOcupados).not.toHaveBeenCalled();
  });
});
