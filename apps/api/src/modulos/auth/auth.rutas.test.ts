import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { crearApp } from '../../app.js';
import { Prisma } from '../../generated/prisma/client.js';
import { compararContrasena, hashearContrasena } from '../../lib/contrasena.js';
import {
  firmarToken,
  firmarTokenRestablecimiento,
  NOMBRE_COOKIE_SESION,
  versionDelToken,
} from '../../lib/jwt.js';

// Se mockea el repositorio (no el servicio): así se ejercita la cadena real
// rutas → controlador → servicio, y solo se reemplaza el punto de contacto con
// Prisma. Evita necesitar Postgres en CI (ci.yml no levanta un servicio de DB
// para el job de test) sin perder cobertura sobre la lógica de auth.
vi.mock('./auth.repositorio.js', () => ({
  buscarUsuarioPorEmail: vi.fn(),
  buscarClientePorTelefono: vi.fn(),
  crearUsuarioCliente: vi.fn(),
  buscarClientePorUsuarioId: vi.fn(),
  buscarUsuarioPorId: vi.fn(),
  actualizarContrasena: vi.fn(),
  invalidarSesiones: vi.fn(),
}));
// El envío de correo también se mockea: los tests no llaman a Resend.
vi.mock('../../lib/correo.js', () => ({ enviarCorreo: vi.fn() }));

const {
  buscarUsuarioPorEmail,
  buscarClientePorTelefono,
  crearUsuarioCliente,
  buscarClientePorUsuarioId,
  buscarUsuarioPorId,
  actualizarContrasena,
  invalidarSesiones,
} = await import('./auth.repositorio.js');
const { enviarCorreo } = await import('../../lib/correo.js');
const invalidarSesionesMock = vi.mocked(invalidarSesiones);
const buscarUsuarioPorIdMock = vi.mocked(buscarUsuarioPorId);
const actualizarContrasenaMock = vi.mocked(actualizarContrasena);
const enviarCorreoMock = vi.mocked(enviarCorreo);
const buscarUsuarioPorEmailMock = vi.mocked(buscarUsuarioPorEmail);
const buscarClientePorTelefonoMock = vi.mocked(buscarClientePorTelefono);
const crearUsuarioClienteMock = vi.mocked(crearUsuarioCliente);
const buscarClientePorUsuarioIdMock = vi.mocked(buscarClientePorUsuarioId);

const app = crearApp();

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    buscarUsuarioPorEmailMock.mockReset();
  });

  it('con credenciales válidas responde 200, setea la cookie httpOnly y no expone el token en el body', async () => {
    const hash = await hashearContrasena('contrasena-correcta');
    buscarUsuarioPorEmailMock.mockResolvedValue({
      id: 1,
      email: 'ge@confluens.test',
      hashContrasena: hash,
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'GERENTE_GENERAL',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    const respuesta = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ge@confluens.test', contrasena: 'contrasena-correcta' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({
      data: { id: 1, email: 'ge@confluens.test', rol: 'GERENTE_GENERAL' },
    });
    expect(respuesta.body.data.token).toBeUndefined();
    const cookies = respuesta.headers['set-cookie'] as unknown as string[];
    expect(
      cookies.some((c) => c.startsWith(`${NOMBRE_COOKIE_SESION}=`) && c.includes('HttpOnly')),
    ).toBe(true);
  });

  it('un Cliente registrado inicia sesión aunque escriba el email con otras mayúsculas (C5 de HU-48)', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue({
      id: 7,
      email: 'ana@empresa.com',
      hashContrasena: await hashearContrasena('secreta123'),
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'CLIENTE',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    const respuesta = await request(app)
      .post('/api/auth/login')
      .send({ email: ' Ana@Empresa.com', contrasena: 'secreta123' });

    expect(buscarUsuarioPorEmailMock).toHaveBeenCalledWith('ana@empresa.com');
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data.rol).toBe('CLIENTE');
  });

  it('con contraseña incorrecta responde 401 sin indicar cuál dato falló (criterio 2)', async () => {
    const hash = await hashearContrasena('contrasena-correcta');
    buscarUsuarioPorEmailMock.mockResolvedValue({
      id: 1,
      email: 'ge@confluens.test',
      hashContrasena: hash,
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'GERENTE_GENERAL',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    const respuesta = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ge@confluens.test', contrasena: 'incorrecta' });

    expect(respuesta.status).toBe(401);
    expect(respuesta.body.error.code).toBe('UNAUTHENTICATED');
    expect(respuesta.body.error.message.toLowerCase()).not.toContain('contraseña');
    expect(respuesta.body.error.message.toLowerCase()).not.toContain('email');
  });

  it('con email inexistente responde el mismo 401 genérico (criterio 2)', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue(null);

    const respuesta = await request(app)
      .post('/api/auth/login')
      .send({ email: 'no-existe@confluens.test', contrasena: 'lo-que-sea' });

    expect(respuesta.status).toBe(401);
    expect(respuesta.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('con body inválido (falta contrasena) responde 400 VALIDATION_ERROR', async () => {
    const respuesta = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ge@confluens.test' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/auth/logout', () => {
  beforeEach(() => {
    invalidarSesionesMock.mockReset();
  });

  it('responde 204 y limpia la cookie de sesión', async () => {
    const respuesta = await request(app).post('/api/auth/logout');

    expect(respuesta.status).toBe(204);
    const cookies = respuesta.headers['set-cookie'] as unknown as string[];
    // clearCookie fija la cookie vacía con fecha de expiración en el pasado.
    expect(cookies.some((c) => c.startsWith(`${NOMBRE_COOKIE_SESION}=;`))).toBe(true);
    // Sin cookie no hay sesión que invalidar.
    expect(invalidarSesionesMock).not.toHaveBeenCalled();
  });

  it('con sesión invalida en la base todos los tokens del usuario (M2)', async () => {
    const token = firmarToken({ id: 9, email: 'ge@confluens.test', rol: 'GERENTE_GENERAL' }, 2);

    const respuesta = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`${NOMBRE_COOKIE_SESION}=${token}`]);

    expect(respuesta.status).toBe(204);
    // Con la versión del token: el repositorio solo invalida si sigue siendo la vigente.
    expect(invalidarSesionesMock).toHaveBeenCalledWith(9, 2);
  });

  it('con un token sin versión responde 204 sin tocar la base', async () => {
    const token = firmarToken({ id: 9, email: 'ge@confluens.test', rol: 'GERENTE_GENERAL' });

    const respuesta = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`${NOMBRE_COOKIE_SESION}=${token}`]);

    expect(respuesta.status).toBe(204);
    expect(invalidarSesionesMock).not.toHaveBeenCalled();
  });

  it('con una cookie adulterada responde 204 sin tocar la base', async () => {
    const respuesta = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [`${NOMBRE_COOKIE_SESION}=token-forjado`]);

    expect(respuesta.status).toBe(204);
    expect(invalidarSesionesMock).not.toHaveBeenCalled();
  });
});

describe('GET /api/auth/yo', () => {
  it('sin cookie responde 401 UNAUTHENTICATED', async () => {
    const respuesta = await request(app).get('/api/auth/yo');

    expect(respuesta.status).toBe(401);
    expect(respuesta.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('con cookie válida responde 200 con la sesión', async () => {
    const token = firmarToken({ id: 1, email: 'ge@confluens.test', rol: 'GERENTE_GENERAL' });

    const respuesta = await request(app)
      .get('/api/auth/yo')
      .set('Cookie', [`${NOMBRE_COOKIE_SESION}=${token}`]);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({
      data: { id: 1, email: 'ge@confluens.test', rol: 'GERENTE_GENERAL' },
    });
  });
});

describe('POST /api/auth/registro', () => {
  const datosValidos = {
    nombre: 'Ana',
    apellido: 'Pérez',
    email: 'ana@empresa.com',
    telefono: '351 555 1234',
    contrasena: 'secreta123',
    aceptaPrivacidad: true,
    mayorDeEdad: true,
  };

  // Ficha de cliente que ya tiene cuenta, para el caso del celular repetido.
  const clienteConCuenta = {
    id: 3,
    nombre: 'Juan',
    apellido: 'Gómez',
    telefono: '+5493515551234',
    correo: 'juan@empresa.com',
    celularVerificadoEn: null,
    activo: true,
    usuarioId: 9,
    etiquetaId: null,
    creadoEn: new Date(),
    actualizadoEn: new Date(),
  };

  beforeEach(() => {
    buscarUsuarioPorEmailMock.mockReset();
    buscarClientePorTelefonoMock.mockReset();
    buscarClientePorTelefonoMock.mockResolvedValue(null);
    crearUsuarioClienteMock.mockReset();
  });

  it('crea la cuenta con rol CLIENTE, responde 201 e inicia la sesión con la cookie httpOnly', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue(null);
    crearUsuarioClienteMock.mockImplementation(async (datos) => ({
      id: 7,
      email: datos.email,
      hashContrasena: datos.hashContrasena,
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'CLIENTE',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    }));

    const respuesta = await request(app).post('/api/auth/registro').send(datosValidos);

    expect(respuesta.status).toBe(201);
    // ADR 0015: la cuenta recién creada tiene el celular sin verificar.
    expect(respuesta.body).toEqual({
      data: { id: 7, email: 'ana@empresa.com', rol: 'CLIENTE', celularVerificado: false },
    });
    const cookies = respuesta.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith(`${NOMBRE_COOKIE_SESION}=`))).toBe(true);
    // La contraseña nunca llega en texto plano al repositorio.
    const [datosGuardados] = crearUsuarioClienteMock.mock.calls[0]!;
    expect(datosGuardados.hashContrasena).not.toBe(datosValidos.contrasena);
    expect(await compararContrasena(datosValidos.contrasena, datosGuardados.hashContrasena)).toBe(
      true,
    );
    // El celular llega normalizado a E.164, listo para wa.me (ver telefono.esquema.ts).
    expect(datosGuardados.telefono).toBe('+5493515551234');
    // Nombre y apellido llegan separados a la ficha del Cliente (HU-48).
    expect(datosGuardados).toMatchObject({ nombre: 'Ana', apellido: 'Pérez' });
  });

  it('con un email ya registrado responde 409 y no crea nada', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue({
      id: 1,
      email: 'ana@empresa.com',
      hashContrasena: 'x',
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'CLIENTE',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    const respuesta = await request(app).post('/api/auth/registro').send(datosValidos);

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.code).toBe('CONFLICT');
    expect(crearUsuarioClienteMock).not.toHaveBeenCalled();
  });

  it('con un celular que ya tiene cuenta responde 409 y no crea nada', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue(null);
    buscarClientePorTelefonoMock.mockResolvedValue(clienteConCuenta);

    const respuesta = await request(app).post('/api/auth/registro').send(datosValidos);

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.code).toBe('CONFLICT');
    expect(respuesta.body.error.message).toContain('celular');
    expect(crearUsuarioClienteMock).not.toHaveBeenCalled();
    // Se busca por el celular normalizado, no por lo que se tipeó en el formulario.
    expect(buscarClientePorTelefonoMock).toHaveBeenCalledWith('+5493515551234');
  });

  // C7: la ficha que el personal cargó antes del registro no tiene cuenta y se vincula, así que su
  // teléfono no puede bloquear a quien se está registrando. Por eso la búsqueda filtra por
  // usuarioId no null (ver auth.repositorio.ts) y acá no hay nada que la haga devolver una ficha.
  it('un celular que está en una ficha sin cuenta no bloquea el registro (C7)', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue(null);
    buscarClientePorTelefonoMock.mockResolvedValue(null);
    crearUsuarioClienteMock.mockImplementation(async (datos) => ({
      id: 7,
      email: datos.email,
      hashContrasena: datos.hashContrasena,
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'CLIENTE',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    }));

    const respuesta = await request(app).post('/api/auth/registro').send(datosValidos);

    expect(respuesta.status).toBe(201);
    expect(crearUsuarioClienteMock).toHaveBeenCalled();
  });

  it('con un nombre con números o símbolos responde 400 y no crea nada', async () => {
    for (const nombre of ['Ana3', 'Ana!', '<script>']) {
      const respuesta = await request(app)
        .post('/api/auth/registro')
        .send({ ...datosValidos, nombre });

      expect(respuesta.status).toBe(400);
      expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(crearUsuarioClienteMock).not.toHaveBeenCalled();
  });

  it('con un apellido de más de 30 caracteres responde 400 y no crea nada', async () => {
    const respuesta = await request(app)
      .post('/api/auth/registro')
      .send({ ...datosValidos, apellido: 'a'.repeat(31) });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
    expect(crearUsuarioClienteMock).not.toHaveBeenCalled();
  });

  it('sin apellido responde 400 VALIDATION_ERROR y no crea nada', async () => {
    const respuesta = await request(app)
      .post('/api/auth/registro')
      .send({ ...datosValidos, apellido: '  ' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
    expect(crearUsuarioClienteMock).not.toHaveBeenCalled();
  });

  it('sin teléfono responde 400 VALIDATION_ERROR', async () => {
    const respuesta = await request(app)
      .post('/api/auth/registro')
      .send({ ...datosValidos, telefono: '' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('con un email sin formato válido responde 400 indicando el campo (C2)', async () => {
    const respuesta = await request(app)
      .post('/api/auth/registro')
      .send({ ...datosValidos, email: 'ana@' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.details).toEqual([expect.objectContaining({ campo: 'email' })]);
    expect(crearUsuarioClienteMock).not.toHaveBeenCalled();
  });

  it('con un teléfono que no es un celular válido responde 400 indicando el campo', async () => {
    const respuesta = await request(app)
      .post('/api/auth/registro')
      .send({ ...datosValidos, telefono: '4567890' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.details).toEqual([expect.objectContaining({ campo: 'telefono' })]);
    expect(crearUsuarioClienteMock).not.toHaveBeenCalled();
  });

  it('busca y guarda el email en minúsculas, así otra capitalización no crea otra cuenta (C3)', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue(null);
    crearUsuarioClienteMock.mockImplementation(async (datos) => ({
      id: 7,
      email: datos.email,
      hashContrasena: datos.hashContrasena,
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'CLIENTE',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    }));

    await request(app)
      .post('/api/auth/registro')
      .send({ ...datosValidos, email: '  Ana@Empresa.COM ' });

    expect(buscarUsuarioPorEmailMock).toHaveBeenCalledWith('ana@empresa.com');
    expect(crearUsuarioClienteMock.mock.calls[0]![0].email).toBe('ana@empresa.com');
  });

  it('si otro registro con el mismo email gana la carrera responde 409, no 500 (C3)', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue(null);
    crearUsuarioClienteMock.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    const respuesta = await request(app).post('/api/auth/registro').send(datosValidos);

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.code).toBe('CONFLICT');
  });
});

describe('GET /api/auth/perfil', () => {
  // La etiqueta es solo para el personal: aunque el cliente tenga una, el perfil no la devuelve.
  it('con sesión de CLIENTE devuelve sus datos comerciales, sin su etiqueta', async () => {
    buscarClientePorUsuarioIdMock.mockResolvedValue({
      id: 3,
      nombre: 'Ana',
      apellido: 'Pérez',
      telefono: '351 555 1234',
      correo: 'ana@empresa.com',
      celularVerificadoEn: null,
      activo: true,
      usuarioId: 7,
      etiquetaId: 4,
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });
    const token = firmarToken({ id: 7, email: 'ana@empresa.com', rol: 'CLIENTE' });

    const respuesta = await request(app)
      .get('/api/auth/perfil')
      .set('Cookie', [`${NOMBRE_COOKIE_SESION}=${token}`]);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({
      data: {
        nombre: 'Ana',
        apellido: 'Pérez',
        telefono: '351 555 1234',
        correo: 'ana@empresa.com',
      },
    });
  });

  it('con sesión del personal responde 403', async () => {
    const token = firmarToken({ id: 1, email: 're@confluens.test', rol: 'RESPONSABLE_EVENTOS' });

    const respuesta = await request(app)
      .get('/api/auth/perfil')
      .set('Cookie', [`${NOMBRE_COOKIE_SESION}=${token}`]);

    expect(respuesta.status).toBe(403);
  });
});

// C8 de HU-48: olvidé mi contraseña, para clientes y personal.
describe('POST /api/auth/contrasena/olvido', () => {
  beforeEach(() => {
    buscarUsuarioPorEmailMock.mockReset();
    enviarCorreoMock.mockReset();
  });

  it('con un email registrado responde 204 y manda el enlace a ese email', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue({
      id: 1,
      email: 're@confluens.test',
      hashContrasena: await hashearContrasena('x'),
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'RESPONSABLE_EVENTOS',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });

    const respuesta = await request(app)
      .post('/api/auth/contrasena/olvido')
      .send({ email: 'RE@confluens.test' });

    expect(respuesta.status).toBe(204);
    // El envío corre después de responder.
    await vi.waitFor(() => expect(enviarCorreoMock).toHaveBeenCalledTimes(1));
    expect(buscarUsuarioPorEmailMock).toHaveBeenCalledWith('re@confluens.test');
    expect(enviarCorreoMock.mock.calls[0]![0].para).toBe('re@confluens.test');
  });

  it('con un email sin cuenta responde el mismo 204 y no manda nada', async () => {
    buscarUsuarioPorEmailMock.mockResolvedValue(null);

    const respuesta = await request(app)
      .post('/api/auth/contrasena/olvido')
      .send({ email: 'nadie@empresa.com' });

    expect(respuesta.status).toBe(204);
    await vi.waitFor(() => expect(buscarUsuarioPorEmailMock).toHaveBeenCalled());
    expect(enviarCorreoMock).not.toHaveBeenCalled();
  });

  it('con un email sin formato válido responde 400 indicando el campo', async () => {
    const respuesta = await request(app)
      .post('/api/auth/contrasena/olvido')
      .send({ email: 'ana@' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.details).toEqual([expect.objectContaining({ campo: 'email' })]);
  });
});

describe('POST /api/auth/contrasena/restablecer', () => {
  beforeEach(() => {
    buscarUsuarioPorIdMock.mockReset();
    actualizarContrasenaMock.mockReset();
  });

  it('con un token válido cambia la contraseña, responde 200 e inicia la sesión', async () => {
    const hashActual = await hashearContrasena('vieja-123');
    buscarUsuarioPorIdMock.mockResolvedValue({
      id: 1,
      email: 're@confluens.test',
      hashContrasena: hashActual,
      cliente: null,
      versionSesion: 0,
      ultimaActividad: null,

      activo: true,
      rol: 'RESPONSABLE_EVENTOS',
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    });
    // El repositorio sube la versión de sesión (M2): las sesiones abiertas caen.
    actualizarContrasenaMock.mockResolvedValue(1);

    const respuesta = await request(app)
      .post('/api/auth/contrasena/restablecer')
      .send({ token: firmarTokenRestablecimiento(1, hashActual), contrasena: 'nueva-456' });

    expect(respuesta.status).toBe(200);
    const cookieSesion = (respuesta.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith(`${NOMBRE_COOKIE_SESION}=`))!
      .split(';')[0]!
      .slice(NOMBRE_COOKIE_SESION.length + 1);
    expect(versionDelToken(cookieSesion)).toBe(1);
    expect(respuesta.body).toEqual({
      data: { id: 1, email: 're@confluens.test', rol: 'RESPONSABLE_EVENTOS' },
    });
    const cookies = respuesta.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith(`${NOMBRE_COOKIE_SESION}=`))).toBe(true);
    const [, hashNuevo] = actualizarContrasenaMock.mock.calls[0]!;
    expect(await compararContrasena('nueva-456', hashNuevo)).toBe(true);
  });

  it('con un token inválido responde 422 y no cambia nada', async () => {
    const respuesta = await request(app)
      .post('/api/auth/contrasena/restablecer')
      .send({ token: 'no-es-un-token', contrasena: 'nueva-456' });

    expect(respuesta.status).toBe(422);
    expect(respuesta.body.error.code).toBe('BUSINESS_RULE_VIOLATION');
    expect(actualizarContrasenaMock).not.toHaveBeenCalled();
  });

  // Un RE con la contraseña de `hash`. Va en una variable y no literal en mockResolvedValue: así
  // `activo` (HU-31 del backlog) no choca con el tipo de Usuario antes de que exista la columna.
  const usuarioConHash = (hash: string, versionSesion = 0) => {
    const usuario = {
      id: 1,
      email: 're@confluens.test',
      hashContrasena: hash,
      cliente: null,
      versionSesion,
      ultimaActividad: null,
      activo: true,
      rol: 'RESPONSABLE_EVENTOS' as const,
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    };
    return usuario;
  };

  // El enlace sirve una sola vez: se firma con el hash de la contraseña de ese momento, así que una
  // vez cambiada deja de verificar (C8 de HU-48).
  it('un enlace ya usado (la contraseña cambió desde que se firmó) responde 422', async () => {
    const hashViejo = await hashearContrasena('vieja-123');
    const token = firmarTokenRestablecimiento(1, hashViejo);
    buscarUsuarioPorIdMock.mockResolvedValue(
      usuarioConHash(await hashearContrasena('ya-cambiada-456'), 1),
    );

    const respuesta = await request(app)
      .post('/api/auth/contrasena/restablecer')
      .send({ token, contrasena: 'otra-789' });

    expect(respuesta.status).toBe(422);
    expect(respuesta.body.error.message).toBe('El enlace venció o ya se usó. Pedí uno nuevo.');
    expect(actualizarContrasenaMock).not.toHaveBeenCalled();
  });

  // El enlace vence a los 30 minutos.
  it('un enlace de hace más de 30 minutos responde 422', async () => {
    const hashActual = await hashearContrasena('vieja-123');
    buscarUsuarioPorIdMock.mockResolvedValue(usuarioConHash(hashActual));
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-11-07T10:00:00.000Z'));
      const token = firmarTokenRestablecimiento(1, hashActual);
      vi.setSystemTime(new Date('2026-11-07T10:31:00.000Z'));

      const respuesta = await request(app)
        .post('/api/auth/contrasena/restablecer')
        .send({ token, contrasena: 'nueva-456' });

      expect(respuesta.status).toBe(422);
      expect(actualizarContrasenaMock).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('con una contraseña de menos de 8 caracteres responde 400', async () => {
    const respuesta = await request(app)
      .post('/api/auth/contrasena/restablecer')
      .send({ token: 'x', contrasena: '123' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.details).toEqual([
      expect.objectContaining({ campo: 'contrasena' }),
    ]);
  });
});
