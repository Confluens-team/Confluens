import { describe, expect, it } from 'vitest';

import { ErrorApi } from '../../lib/errores.js';
import { proveedorEnConsola } from '../../lib/verificacion-celular.js';
import type { CelularRepositorio, RestablecimientoRepositorio } from './auth.repositorio.js';
import {
  cambiarCelularSinVerificar,
  enviarCodigoCelular,
  verificarCodigoCelular,
} from './auth.servicio.js';

// Verificación del celular del cliente (ADR 0015), con un repositorio en memoria y el proveedor de la
// consola con un código fijo: sin Prisma ni Bird.

const CELULAR = '+5493516123456';
const CODIGO = '654321';

function preparar(celularVerificadoEn: Date | null = null) {
  const cliente = {
    id: 3,
    nombre: 'Ana',
    apellido: 'Pérez',
    telefono: CELULAR,
    correo: 'ana@empresa.com',
    celularVerificadoEn,
    activo: true,
    usuarioId: 7,
    etiquetaId: null,
    creadoEn: new Date(),
    actualizadoEn: new Date(),
  };
  const usuario = {
    id: 7,
    email: 'ana@empresa.com',
    hashContrasena: 'hash',
    rol: 'CLIENTE' as const,
    versionSesion: 0,
    ultimaActividad: null,
    activo: true,
    creadoEn: new Date(),
    actualizadoEn: new Date(),
    get cliente() {
      return { celularVerificadoEn: cliente.celularVerificadoEn };
    },
  };
  // Un cliente con otra cuenta y otro celular, para el chequeo de duplicados.
  const otro = { ...cliente, id: 9, usuarioId: 11, telefono: '+5493517000000' };

  const repositorio: CelularRepositorio & RestablecimientoRepositorio = {
    buscarClientePorUsuarioId: async (id) => (id === usuario.id ? cliente : null),
    buscarClientePorTelefono: async (telefono) =>
      [cliente, otro].find((c) => c.telefono === telefono) ?? null,
    marcarCelularVerificado: async () => {
      cliente.celularVerificadoEn = new Date();
    },
    cambiarCelular: async (_id, telefono) => {
      cliente.telefono = telefono;
      cliente.celularVerificadoEn = null;
    },
    buscarUsuarioPorEmail: async () => usuario,
    buscarUsuarioPorId: async (id) => (id === usuario.id ? usuario : null),
    actualizarContrasena: async () => 0,
  };
  const mostrados: string[] = [];
  const proveedor = proveedorEnConsola(
    Date.now,
    () => CODIGO,
    (m) => mostrados.push(m),
  );
  return { cliente, repositorio, proveedor, mostrados };
}

async function errorDe(promesa: Promise<unknown>): Promise<ErrorApi> {
  const error = await promesa.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ErrorApi);
  return error as ErrorApi;
}

describe('enviarCodigoCelular (ADR 0015)', () => {
  it('manda el código al celular de la ficha y devuelve a qué número', async () => {
    const { repositorio, proveedor, mostrados } = preparar();

    expect(await enviarCodigoCelular(7, repositorio, proveedor)).toEqual({ celular: CELULAR });
    expect(mostrados[0]).toContain(CELULAR);
  });

  it('con el celular ya verificado responde 422 y no manda nada', async () => {
    const { repositorio, proveedor, mostrados } = preparar(new Date());

    const error = await errorDe(enviarCodigoCelular(7, repositorio, proveedor));

    expect(error.status).toBe(422);
    expect(mostrados).toHaveLength(0);
  });

  it('una sesión sin ficha de cliente responde 404', async () => {
    const { repositorio, proveedor } = preparar();
    expect((await errorDe(enviarCodigoCelular(99, repositorio, proveedor))).status).toBe(404);
  });
});

describe('verificarCodigoCelular (ADR 0015)', () => {
  it('con el código correcto marca el celular y devuelve la sesión verificada', async () => {
    const { cliente, repositorio, proveedor } = preparar();
    await enviarCodigoCelular(7, repositorio, proveedor);

    const sesion = await verificarCodigoCelular(7, { codigo: CODIGO }, repositorio, proveedor);

    expect(sesion).toEqual({
      id: 7,
      email: 'ana@empresa.com',
      rol: 'CLIENTE',
      celularVerificado: true,
    });
    expect(cliente.celularVerificadoEn).toBeInstanceOf(Date);
  });

  it('con un código incorrecto responde 422 sobre el campo código y no marca nada', async () => {
    const { cliente, repositorio, proveedor } = preparar();
    await enviarCodigoCelular(7, repositorio, proveedor);

    const error = await errorDe(
      verificarCodigoCelular(7, { codigo: '000000' }, repositorio, proveedor),
    );

    expect(error.status).toBe(422);
    expect(error.detalles?.[0]?.campo).toBe('codigo');
    expect(error.message).toContain('no es correcto');
    expect(cliente.celularVerificadoEn).toBeNull();
  });

  it('sin código pedido (o vencido) pide uno nuevo', async () => {
    const { repositorio, proveedor } = preparar();

    const error = await errorDe(
      verificarCodigoCelular(7, { codigo: CODIGO }, repositorio, proveedor),
    );

    expect(error.message).toContain('Pedí uno nuevo');
  });

  it('con los intentos agotados pide uno nuevo', async () => {
    const { repositorio, proveedor } = preparar();
    await enviarCodigoCelular(7, repositorio, proveedor);
    for (let i = 0; i < 4; i++) {
      await verificarCodigoCelular(7, { codigo: '000000' }, repositorio, proveedor).catch(() => {});
    }

    const error = await errorDe(
      verificarCodigoCelular(7, { codigo: '000000' }, repositorio, proveedor),
    );

    expect(error.message).toContain('demasiadas veces');
  });

  it('si ya estaba verificado devuelve la sesión sin volver a chequear', async () => {
    const { repositorio, proveedor } = preparar(new Date());

    const sesion = await verificarCodigoCelular(7, { codigo: '000000' }, repositorio, proveedor);

    expect(sesion.celularVerificado).toBe(true);
  });
});

describe('cambiarCelularSinVerificar (ADR 0015)', () => {
  it('cambia el número y lo deja sin verificar', async () => {
    const { cliente, repositorio } = preparar();

    await cambiarCelularSinVerificar(7, { telefono: '+5491123456789' }, repositorio);

    expect(cliente.telefono).toBe('+5491123456789');
    expect(cliente.celularVerificadoEn).toBeNull();
  });

  it('un número de otra cuenta responde 409, como en el registro', async () => {
    const { cliente, repositorio } = preparar();

    const error = await errorDe(
      cambiarCelularSinVerificar(7, { telefono: '+5493517000000' }, repositorio),
    );

    expect(error.status).toBe(409);
    expect(cliente.telefono).toBe(CELULAR);
  });

  it('un celular ya verificado no se cambia por acá', async () => {
    const { repositorio } = preparar(new Date());

    const error = await errorDe(
      cambiarCelularSinVerificar(7, { telefono: '+5491123456789' }, repositorio),
    );

    expect(error.status).toBe(422);
  });
});
