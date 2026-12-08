import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearApp } from '../../app.js';
import { firmarToken, NOMBRE_COOKIE_SESION } from '../../lib/jwt.js';

// Se mockea el repositorio: se ejercita rutas → controlador → servicio sin Postgres.
vi.mock('./formatos-armado.repositorio.js', () => ({
  listar: vi.fn(),
  buscarPorId: vi.fn(),
  actualizarFoto: vi.fn(),
}));

const { listar, buscarPorId, actualizarFoto } = await import('./formatos-armado.repositorio.js');
const listarMock = vi.mocked(listar);
const buscarPorIdMock = vi.mocked(buscarPorId);
const actualizarFotoMock = vi.mocked(actualizarFoto);

const app = crearApp();

const banquete = { id: 5, nombre: 'Banquete', orden: 5, fotoUrl: null };

function cookie(rol: string) {
  return `${NOMBRE_COOKIE_SESION}=${firmarToken({ id: 9, email: 'x@confluens.test', rol } as never)}`;
}

beforeEach(() => {
  listarMock.mockReset();
  buscarPorIdMock.mockReset();
  actualizarFotoMock.mockReset();
});

describe('GET /api/formatos-armado', () => {
  it('sin sesión responde 200 con los formatos', async () => {
    listarMock.mockResolvedValue([banquete]);

    const respuesta = await request(app).get('/api/formatos-armado');

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data).toEqual([banquete]);
  });
});

describe('PATCH /api/formatos-armado/:id/foto', () => {
  it('el Administrador del Sistema guarda la foto y queda auditado con su usuario', async () => {
    buscarPorIdMock.mockResolvedValue(banquete);
    actualizarFotoMock.mockResolvedValue({ ...banquete, fotoUrl: 'https://ejemplo.test/b.jpg' });

    const respuesta = await request(app)
      .patch('/api/formatos-armado/5/foto')
      .set('Cookie', [cookie('ADMINISTRADOR_SISTEMA')])
      .send({ fotoUrl: 'https://ejemplo.test/b.jpg' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data.fotoUrl).toBe('https://ejemplo.test/b.jpg');
    expect(actualizarFotoMock).toHaveBeenCalledWith(5, 'https://ejemplo.test/b.jpg', null, 9);
  });

  it('si el formato no existe responde 404', async () => {
    buscarPorIdMock.mockResolvedValue(null);

    const respuesta = await request(app)
      .patch('/api/formatos-armado/99/foto')
      .set('Cookie', [cookie('GERENTE_GENERAL')])
      .send({ fotoUrl: null });

    expect(respuesta.status).toBe(404);
    expect(actualizarFotoMock).not.toHaveBeenCalled();
  });

  it('sin sesión responde 401', async () => {
    const respuesta = await request(app)
      .patch('/api/formatos-armado/5/foto')
      .send({ fotoUrl: null });

    expect(respuesta.status).toBe(401);
  });

  it('un rol que no cambia fotos recibe 403', async () => {
    const respuesta = await request(app)
      .patch('/api/formatos-armado/5/foto')
      .set('Cookie', [cookie('RESPONSABLE_EVENTOS')])
      .send({ fotoUrl: null });

    expect(respuesta.status).toBe(403);
    expect(actualizarFotoMock).not.toHaveBeenCalled();
  });
});
