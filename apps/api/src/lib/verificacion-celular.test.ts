import { afterEach, describe, expect, it, vi } from 'vitest';

import { ErrorApi } from './errores.js';
import {
  proveedorBird,
  proveedorEnConsola,
  proveedorVerificacion,
} from './verificacion-celular.js';

const CELULAR = '+5493516123456';

describe('proveedorEnConsola (desarrollo y tests, ADR 0015)', () => {
  function preparar() {
    let ahora = 0;
    const mostrados: string[] = [];
    const proveedor = proveedorEnConsola(
      () => ahora,
      () => '123456',
      (mensaje) => mostrados.push(mensaje),
    );
    return { proveedor, mostrados, avanzar: (ms: number) => (ahora += ms) };
  }

  it('muestra el código en la consola y lo acepta una sola vez', async () => {
    const { proveedor, mostrados } = preparar();
    await proveedor.enviar(CELULAR);

    expect(mostrados[0]).toContain('123456');
    expect(mostrados[0]).toContain(CELULAR);
    expect(await proveedor.chequear(CELULAR, '123456')).toEqual({ estado: 'verificado' });
    expect(await proveedor.chequear(CELULAR, '123456')).toEqual({ estado: 'vencido' });
  });

  it('un código incorrecto descuenta intentos y al quinto se agota', async () => {
    const { proveedor } = preparar();
    await proveedor.enviar(CELULAR);

    expect(await proveedor.chequear(CELULAR, '000000')).toEqual({
      estado: 'incorrecto',
      intentosRestantes: 4,
    });
    for (let i = 0; i < 3; i++) await proveedor.chequear(CELULAR, '000000');
    expect(await proveedor.chequear(CELULAR, '000000')).toEqual({ estado: 'agotado' });
    // Agotado, ni el correcto sirve: hay que pedir otro.
    expect(await proveedor.chequear(CELULAR, '123456')).toEqual({ estado: 'vencido' });
  });

  it('el código vence a los 10 minutos', async () => {
    const { proveedor, avanzar } = preparar();
    await proveedor.enviar(CELULAR);
    avanzar(10 * 60 * 1000 + 1);

    expect(await proveedor.chequear(CELULAR, '123456')).toEqual({ estado: 'vencido' });
  });

  it('sin código pedido, cualquier chequeo es vencido', async () => {
    const { proveedor } = preparar();
    expect(await proveedor.chequear(CELULAR, '123456')).toEqual({ estado: 'vencido' });
  });
});

describe('proveedorBird (ADR 0015)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function respuesta(status: number, cuerpo: unknown = {}) {
    return new Response(JSON.stringify(cuerpo), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  function conFetch(...respuestas: Response[]) {
    const fetchMock = vi.fn();
    for (const r of respuestas) fetchMock.mockResolvedValueOnce(r);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('pide la verificación por WhatsApp y SMS, en español y con 6 dígitos', async () => {
    const fetchMock = conFetch(respuesta(200, { id: 'vrf_1', status: 'pending' }));

    await proveedorBird('bk_us1_prueba').enviar(CELULAR);

    const [url, opciones] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://us1.platform.bird.com/v1/verify/verifications');
    expect(opciones.headers.Authorization).toBe('Bearer bk_us1_prueba');
    expect(JSON.parse(opciones.body)).toEqual({
      to: { phone_number: CELULAR },
      options: { channels: ['whatsapp', 'sms'], language: 'es', code_length: 6 },
    });
  });

  it('usa la región de BIRD_REGION', async () => {
    vi.stubEnv('BIRD_REGION', 'eu1');
    const fetchMock = conFetch(respuesta(200));

    await proveedorBird('bk_eu1_prueba').enviar(CELULAR);

    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://eu1.platform.bird.com/v1/verify/verifications',
    );
  });

  it('el tope de envíos de Bird (429) llega al cliente como 429', async () => {
    conFetch(respuesta(429, { error: { type: 'rate_limit_error' } }));

    const error = await proveedorBird('clave')
      .enviar(CELULAR)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ErrorApi);
    expect((error as ErrorApi).status).toBe(429);
  });

  it('un número que Bird no acepta (422) es un 422 sobre el teléfono', async () => {
    conFetch(respuesta(422, { error: { type: 'validation_error' } }));

    const error = await proveedorBird('clave')
      .enviar(CELULAR)
      .catch((e: unknown) => e);

    expect((error as ErrorApi).status).toBe(422);
    expect((error as ErrorApi).detalles?.[0]?.campo).toBe('telefono');
  });

  it('sin saldo (402) es un error interno, no un error del cliente', async () => {
    conFetch(respuesta(402, { error: { type: 'payment_required' } }));

    const error = await proveedorBird('clave')
      .enviar(CELULAR)
      .catch((e: unknown) => e);

    expect(error).not.toBeInstanceOf(ErrorApi);
    expect((error as Error).message).toContain('402');
  });

  it('traduce el chequeo de Bird', async () => {
    const pendiente = { status: 'pending' };
    conFetch(
      respuesta(200, { success: true, reason: null, attempts_remaining: null }),
      respuesta(200, {
        success: false,
        reason: 'incorrect_code',
        attempts_remaining: 3,
        verification: pendiente,
      }),
      respuesta(200, { success: false, reason: 'attempts_exhausted', attempts_remaining: null }),
      respuesta(200, { success: false, reason: 'expired', attempts_remaining: null }),
      respuesta(404, { error: { code: 'E13000' } }),
    );
    const bird = proveedorBird('clave');

    expect(await bird.chequear(CELULAR, '123456')).toEqual({ estado: 'verificado' });
    expect(await bird.chequear(CELULAR, '000000')).toEqual({
      estado: 'incorrecto',
      intentosRestantes: 3,
    });
    expect(await bird.chequear(CELULAR, '000000')).toEqual({ estado: 'agotado' });
    expect(await bird.chequear(CELULAR, '123456')).toEqual({ estado: 'vencido' });
    expect(await bird.chequear(CELULAR, '123456')).toEqual({ estado: 'vencido' });
  });

  it('manda el código al endpoint de chequeo', async () => {
    const fetchMock = conFetch(respuesta(200, { success: true, reason: null }));

    await proveedorBird('clave').chequear(CELULAR, '123456');

    const [url, opciones] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://us1.platform.bird.com/v1/verify/verifications/check');
    expect(JSON.parse(opciones.body)).toEqual({ to: { phone_number: CELULAR }, code: '123456' });
  });
});

describe('proveedorVerificacion: según el entorno', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('en producción, sin BIRD_API_KEY, es un error', () => {
    vi.stubEnv('BIRD_API_KEY', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => proveedorVerificacion()).toThrow('BIRD_API_KEY');
  });

  it('fuera de producción, sin clave, usa la consola y conserva los códigos entre pedidos', () => {
    vi.stubEnv('BIRD_API_KEY', '');
    expect(proveedorVerificacion()).toBe(proveedorVerificacion());
  });
});
