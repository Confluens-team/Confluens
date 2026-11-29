import { afterEach, describe, expect, it, vi } from 'vitest';

import { enviarCorreo } from './correo.js';

const correo = { para: 'ana@empresa.com', asunto: 'Asunto', texto: 'Texto', html: '<p>Texto</p>' };

describe('enviarCorreo: remitente', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function enviarYLeerRemitente() {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('RESEND_API_KEY', 're_prueba');
    return enviarCorreo(correo).then(() => JSON.parse(fetchMock.mock.calls[0]![1].body).from);
  }

  it('con CORREO_REMITENTE vacía usa el remitente de prueba de Resend', async () => {
    vi.stubEnv('CORREO_REMITENTE', '');
    expect(await enviarYLeerRemitente()).toBe('Los Abuelos <onboarding@resend.dev>');
  });

  it('con dominio propio usa CORREO_REMITENTE', async () => {
    vi.stubEnv('CORREO_REMITENTE', 'Los Abuelos <consultas@losabuelos.com.ar>');
    expect(await enviarYLeerRemitente()).toBe('Los Abuelos <consultas@losabuelos.com.ar>');
  });
});
