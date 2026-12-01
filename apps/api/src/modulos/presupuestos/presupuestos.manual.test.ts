import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { esquemaCrearConsultaManual } from '@confluens/shared';

import { crearApp } from '../../app.js';
import { Prisma } from '../../generated/prisma/client.js';
import { firmarToken, NOMBRE_COOKIE_SESION } from '../../lib/jwt.js';
import type { PresupuestosRepositorio } from './presupuestos.repositorio.js';
import { registrarConsultaManual } from './presupuestos.servicio.js';

// Consulta manual del personal (A1 del Sprint 6; dominio.md, «Alta de clientes por el personal»):
// el personal carga una consulta que le llegó por teléfono, WhatsApp o en persona, para un cliente
// que ya existe o para uno nuevo que se da de alta en la misma operación.

// Para las pruebas de la ruta: el servicio usa el repositorio real, que acá no toca la base.
vi.mock('./presupuestos.repositorio.js', () => ({
  buscarClientePorId: vi.fn(),
  buscarClientePorCorreoSinMayusculas: vi.fn(),
  crearCliente: vi.fn(),
  buscarSalonesPorIds: vi.fn(),
  buscarServiciosPorIds: vi.fn(),
  crearEvento: vi.fn(),
  reemplazarSalonesDelEvento: vi.fn(),
  crearPresupuestoConLineas: vi.fn(),
  crearEnTransaccion: vi.fn((ejecutar: (tx: undefined) => unknown) => ejecutar(undefined)),
  obtenerPorcentajeMensual: vi.fn(() => Promise.resolve('0')),
}));

const D = (valor: string) => new Prisma.Decimal(valor);
const parana = {
  id: 5,
  nombre: 'Paraná',
  capacidadMaxima: 200,
  precioJornadaCompleta: D('100000'),
  precioMediaJornada: D('60000'),
};
const coffee = {
  id: 1,
  nombre: 'Coffee Refresh',
  precio: D('1000'),
  porPersona: true,
  tercerizado: false,
  admiteModalidad: false,
  activo: true,
};
const marina = {
  id: 10,
  nombre: 'Marina',
  apellido: 'Gómez',
  correo: 'marina@example.com',
  telefono: '+5493515551234',
};

function repoDeMentira() {
  return {
    buscarClientePorId: vi.fn((id: number) => Promise.resolve(id === marina.id ? marina : null)),
    buscarClientePorCorreoSinMayusculas: vi.fn(() => Promise.resolve(null)),
    crearCliente: vi.fn((datos: object) => Promise.resolve({ id: 11, ...datos })),
    buscarSalonesPorIds: vi.fn((ids: number[]) =>
      Promise.resolve([parana].filter((s) => ids.includes(s.id))),
    ),
    buscarServiciosPorIds: vi.fn((ids: number[]) =>
      Promise.resolve([coffee].filter((s) => ids.includes(s.id))),
    ),
    buscarSolicitud: vi.fn(),
    vincularSolicitudAEvento: vi.fn(),
    crearEvento: vi.fn(() => Promise.resolve({ id: 99 })),
    crearDiasDelEvento: vi.fn((_eventoId: number, dias: { fecha: Date }[]) =>
      Promise.resolve(
        [{ fecha: new Date('2040-04-30') }, ...dias].map((d, i) => ({
          id: 500 + i,
          fecha: d.fecha,
        })),
      ),
    ),
    reemplazarSalonesDelEvento: vi.fn(() => Promise.resolve()),
    crearSalonesDeLosDias: vi.fn(() => Promise.resolve()),
    crearPresupuestoConLineas: vi.fn(() => Promise.resolve({ id: 77 })),
    crearEnTransaccion: vi.fn((ejecutar: (tx: undefined) => unknown) => ejecutar(undefined)),
    obtenerPorcentajeMensual: vi.fn(() => Promise.resolve('0')),
  };
}
const comoRepo = (repo: object) => repo as unknown as PresupuestosRepositorio;

// Los pedidos pasan por el esquema real, como en la ruta.
const pedido = (datos: object) => esquemaCrearConsultaManual.parse(datos);

const unDia = {
  fecha: '2040-04-30',
  cantidadPersonas: 50,
  tipoJornada: 'completa' as const,
  salonIds: [parana.id],
  servicios: [{ servicioId: coffee.id, cantidad: 50 }],
  horaInicioEstimada: '09:00',
  horaFinEstimada: '18:00',
};
const corporativa = (cliente: object, dias: object[] = [unDia]) => ({
  tipo: 'Corporativo',
  cliente,
  consulta: { dias },
});
const social = (cliente: object, consulta: object = {}) => ({
  tipo: 'Social',
  cliente,
  consulta: {
    fecha: '2040-04-30',
    cantidadPersonas: 80,
    tipoJornada: 'completa',
    tipoSocial: 'Cumpleanos',
    ...consulta,
  },
});
const lucia = {
  nombre: 'Lucía',
  apellido: 'Pérez',
  telefono: '+54 9 351 616-7991',
  correo: 'Lucia@Mail.com',
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2040-03-10T15:00:00.000Z'));
});
afterEach(() => vi.useRealTimers());

describe('esquemaCrearConsultaManual', () => {
  it('normaliza el cliente nuevo como el registro: celular en E.164 y correo en minúsculas', () => {
    const datos = pedido(corporativa({ nuevo: lucia }));
    expect(datos.cliente).toEqual({
      nuevo: { ...lucia, telefono: '+5493516167991', correo: 'lucia@mail.com' },
    });
  });

  it('rechaza un celular inválido y un correo mal escrito del cliente nuevo', () => {
    const resultado = esquemaCrearConsultaManual.safeParse(
      corporativa({ nuevo: { ...lucia, telefono: '123', correo: 'lucia' } }),
    );
    expect(resultado.success).toBe(false);
    const campos = resultado.error!.issues.map((problema) => problema.path.join('.'));
    expect(campos).toEqual(
      expect.arrayContaining(['cliente.nuevo.telefono', 'cliente.nuevo.correo']),
    );
  });

  it('pide un cliente: o el id de uno existente o los datos de uno nuevo, no las dos cosas', () => {
    expect(esquemaCrearConsultaManual.safeParse(corporativa({})).success).toBe(false);
    expect(
      esquemaCrearConsultaManual.safeParse(corporativa({ clienteId: 10, nuevo: lucia })).success,
    ).toBe(false);
  });

  it('exige días seguidos en la corporativa y no deja tomar una solicitud en la social', () => {
    const salteado = { ...unDia, fecha: '2040-05-02' };
    expect(
      esquemaCrearConsultaManual.safeParse(corporativa({ clienteId: 10 }, [unDia, salteado]))
        .success,
    ).toBe(false);
    expect(
      esquemaCrearConsultaManual.safeParse(social({ clienteId: 10 }, { solicitudId: 3 })).success,
    ).toBe(false);
  });
});

describe('registrarConsultaManual', () => {
  it('corporativa para un cliente existente: arma el presupuesto Estimado sin crear otra ficha', async () => {
    const repo = repoDeMentira();
    await registrarConsultaManual(pedido(corporativa({ clienteId: marina.id })), comoRepo(repo));

    expect(repo.crearCliente).not.toHaveBeenCalled();
    expect(repo.crearEvento).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: marina.id, tipo: 'Corporativo', cantidadPersonas: 50 }),
      undefined,
    );
    const [guardado] = repo.crearPresupuestoConLineas.mock.calls[0] as unknown as [
      { total: string; venceEn: Date | null; lineas: { descripcion: string }[] },
    ];
    // Salón 100.000 + 50 coffee de 1.000.
    expect(guardado.total).toBe('150000.00');
    expect(guardado.venceEn).not.toBeNull();
    expect(guardado.lineas).toHaveLength(2);
  });

  it('corporativa de varios días: cada día con sus salones, como el cotizador', async () => {
    const repo = repoDeMentira();
    const segundo = { ...unDia, fecha: '2040-05-01', servicios: [] };
    await registrarConsultaManual(
      pedido(corporativa({ clienteId: marina.id }, [unDia, segundo])),
      comoRepo(repo),
    );
    expect(repo.crearDiasDelEvento).toHaveBeenCalledTimes(1);
    expect(repo.crearSalonesDeLosDias).toHaveBeenCalledTimes(1);
  });

  it('social para un cliente nuevo: lo da de alta sin cuenta y deja el presupuesto sin armar', async () => {
    const repo = repoDeMentira();
    await registrarConsultaManual(pedido(social({ nuevo: lucia })), comoRepo(repo));

    expect(repo.crearCliente).toHaveBeenCalledWith(
      {
        nombre: 'Lucía',
        apellido: 'Pérez',
        telefono: '+5493516167991',
        correo: 'lucia@mail.com',
      },
      undefined,
    );
    expect(repo.crearEvento).toHaveBeenCalledWith(
      expect.objectContaining({ clienteId: 11, tipo: 'Social', tipoSocial: 'Cumpleanos' }),
      undefined,
    );
    expect(repo.crearPresupuestoConLineas).toHaveBeenCalledWith(
      expect.objectContaining({ venceEn: null, total: '0.00', lineas: [] }),
      undefined,
    );
  });

  it('cliente nuevo sin apellido: una razón social', async () => {
    const repo = repoDeMentira();
    await registrarConsultaManual(
      pedido(social({ nuevo: { ...lucia, nombre: 'Acme SA', apellido: '' } })),
      comoRepo(repo),
    );
    expect(repo.crearCliente).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Acme SA', apellido: null }),
      undefined,
    );
  });

  it('rechaza con 409 un cliente nuevo con un correo que ya existe, sin crear nada', async () => {
    const repo = repoDeMentira();
    repo.buscarClientePorCorreoSinMayusculas.mockResolvedValue(marina as never);

    await expect(
      registrarConsultaManual(pedido(corporativa({ nuevo: lucia })), comoRepo(repo)),
    ).rejects.toMatchObject({ status: 409 });
    expect(repo.crearCliente).not.toHaveBeenCalled();
    expect(repo.crearEvento).not.toHaveBeenCalled();
  });

  it('responde 404 si el cliente elegido no existe', async () => {
    const repo = repoDeMentira();
    await expect(
      registrarConsultaManual(pedido(social({ clienteId: 404 })), comoRepo(repo)),
    ).rejects.toMatchObject({ status: 404 });
    expect(repo.crearEvento).not.toHaveBeenCalled();
  });

  it('un salón inexistente no deja un cliente nuevo huérfano', async () => {
    const repo = repoDeMentira();
    await expect(
      registrarConsultaManual(
        pedido(corporativa({ nuevo: lucia }, [{ ...unDia, salonIds: [999] }])),
        comoRepo(repo),
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(repo.crearCliente).not.toHaveBeenCalled();
  });
});

describe('POST /presupuestos/manual', () => {
  const app = crearApp();
  const cookieDe = (rol: 'RESPONSABLE_FINANZAS' | 'CLIENTE') =>
    `${NOMBRE_COOKIE_SESION}=${firmarToken({ id: 1, email: 'alguien@confluens.test', rol })}`;

  it('sin sesión responde 401', async () => {
    const respuesta = await request(app)
      .post('/api/presupuestos/manual')
      .send(social({ clienteId: marina.id }));
    expect(respuesta.status).toBe(401);
  });

  it('un cliente no puede cargar consultas a mano (403)', async () => {
    const respuesta = await request(app)
      .post('/api/presupuestos/manual')
      .set('Cookie', [cookieDe('CLIENTE')])
      .send(social({ clienteId: marina.id }));
    expect(respuesta.status).toBe(403);
  });

  it('un celular inválido responde 400 con el campo', async () => {
    const respuesta = await request(app)
      .post('/api/presupuestos/manual')
      .set('Cookie', [cookieDe('RESPONSABLE_FINANZAS')])
      .send(social({ nuevo: { ...lucia, telefono: '12' } }));
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
  });
});
