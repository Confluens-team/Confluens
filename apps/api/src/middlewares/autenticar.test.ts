import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { asincrono } from '../lib/asincrono.js';
import { registrarAuditoria } from '../lib/auditoria.js';
import { firmarToken, NOMBRE_COOKIE_SESION } from '../lib/jwt.js';
import { sesionVigente } from '../lib/sesion-vigente.js';
import { autenticar, autenticarSinCelular } from './autenticar.js';
import { manejadorErrores } from './manejador-errores.js';

// HU-25 del backlog: el usuario de la sesión llega como actor de la auditoría a lo que corre
// después de autenticar, aunque pase por asincrono() y por varios await (como una transacción).
describe('autenticar abre el contexto de la auditoría', () => {
  it('lo que el handler audita queda a nombre del usuario de la sesión', async () => {
    const tx = { auditLog: { create: vi.fn() } };
    const app = express();
    app.use(cookieParser());
    app.post(
      '/prueba',
      autenticar,
      asincrono(async (_req, res) => {
        await new Promise((resolver) => setTimeout(resolver, 1));
        await registrarAuditoria(tx as never, {
          entidad: 'Salon',
          entidadId: 1,
          anterior: { nombre: 'A' },
          nuevo: { nombre: 'B' },
        });
        res.status(204).end();
      }),
    );

    const cookie = `${NOMBRE_COOKIE_SESION}=${firmarToken({
      id: 12,
      email: 'gg@confluens.test',
      rol: 'GERENTE_GENERAL',
    })}`;
    const respuesta = await request(app).post('/prueba').set('Cookie', [cookie]);

    expect(respuesta.status).toBe(204);
    expect(tx.auditLog.create.mock.calls[0]![0].data.usuarioId).toBe(12);
  });
});

// ADR 0015: un cliente que no verificó su celular no puede hacer nada más que verificarlo.
describe('cliente con el celular sin verificar', () => {
  const cookieCliente = `${NOMBRE_COOKIE_SESION}=${firmarToken({
    id: 7,
    email: 'ana@empresa.com',
    rol: 'CLIENTE',
  })}`;

  function app() {
    const aplicacion = express();
    aplicacion.use(cookieParser());
    aplicacion.get('/protegida', autenticar, (_req, res) => {
      res.status(204).end();
    });
    aplicacion.get('/verificacion', autenticarSinCelular, (req, res) => {
      res.json({ data: req.usuario });
    });
    aplicacion.use(manejadorErrores);
    return aplicacion;
  }

  function conCelular(celularVerificado: boolean) {
    vi.mocked(sesionVigente).mockImplementationOnce(async (sesion) => ({
      ...sesion,
      celularVerificado,
    }));
  }

  it('autenticar responde 403 con el detalle en el campo celular', async () => {
    conCelular(false);

    const respuesta = await request(app()).get('/protegida').set('Cookie', [cookieCliente]);

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.code).toBe('FORBIDDEN');
    expect(respuesta.body.error.details).toEqual([
      { campo: 'celular', mensaje: 'Verificá tu celular para seguir' },
    ]);
  });

  it('autenticarSinCelular lo deja pasar y le informa que falta verificar', async () => {
    conCelular(false);

    const respuesta = await request(app()).get('/verificacion').set('Cookie', [cookieCliente]);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data.celularVerificado).toBe(false);
  });

  it('con el celular verificado, autenticar lo deja pasar', async () => {
    conCelular(true);

    const respuesta = await request(app()).get('/protegida').set('Cookie', [cookieCliente]);

    expect(respuesta.status).toBe(204);
  });
});
