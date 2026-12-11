import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearApp } from '../../app.js';
import { firmarToken, NOMBRE_COOKIE_SESION } from '../../lib/jwt.js';

// Se mockea el servicio: acá se prueba el permiso y el formato, no las fuentes externas.
vi.mock('./feriados.servicio.js', () => ({ feriadosVigentes: vi.fn() }));

const { feriadosVigentes } = await import('./feriados.servicio.js');
const feriadosVigentesMock = vi.mocked(feriadosVigentes);

const app = crearApp();

function cookie(rol: string) {
  return `${NOMBRE_COOKIE_SESION}=${firmarToken({ id: 9, email: 'x@confluens.test', rol } as never)}`;
}

beforeEach(() => {
  feriadosVigentesMock.mockReset();
  feriadosVigentesMock.mockResolvedValue(['2026-12-08', '2026-12-25']);
});

describe('GET /api/feriados', () => {
  it('el personal recibe las fechas de los feriados', async () => {
    const respuesta = await request(app)
      .get('/api/feriados')
      .set('Cookie', [cookie('RESPONSABLE_EVENTOS')]);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data).toEqual(['2026-12-08', '2026-12-25']);
  });

  it('sin sesión responde 401', async () => {
    const respuesta = await request(app).get('/api/feriados');

    expect(respuesta.status).toBe(401);
    expect(respuesta.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('un cliente no tiene acceso: responde 403', async () => {
    const respuesta = await request(app)
      .get('/api/feriados')
      .set('Cookie', [cookie('CLIENTE')]);

    expect(respuesta.status).toBe(403);
    expect(feriadosVigentesMock).not.toHaveBeenCalled();
  });
});
