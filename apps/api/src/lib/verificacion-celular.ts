import { randomInt } from 'node:crypto';

import { ErrorApi } from './errores.js';

// Verificación del celular del cliente con Bird Verify (ADR 0015), por su API HTTP: no hace falta su
// SDK para dos endpoints. El código lo genera, lo manda (WhatsApp y, si no se puede, SMS) y lo
// controla Bird: la API nunca lo ve. La duración, los intentos y la espera entre reenvíos se
// configuran en el panel de Bird. Las variables se leen de process.env, como RESEND_API_KEY
// (ADR 0003 y 0006): los tests corren sin variables de entorno.
//
// Sin BIRD_API_KEY, fuera de producción, el código lo genera esta misma API y lo muestra en la
// consola, para poder probar la pantalla del código en local sin gastar mensajes.

// Resultado de chequear un código. `incorrecto` deja reintentar; los otros dos obligan a pedir otro.
export type ResultadoChequeo =
  | { estado: 'verificado' }
  | { estado: 'incorrecto'; intentosRestantes: number | null }
  | { estado: 'vencido' }
  | { estado: 'agotado' };

export interface ProveedorVerificacion {
  enviar(celular: string): Promise<void>;
  chequear(celular: string, codigo: string): Promise<ResultadoChequeo>;
}

const CANALES = ['whatsapp', 'sms'];
const LARGO_DEL_CODIGO = 6;

const MENSAJE_DEMASIADOS = 'Pediste muchos códigos seguidos. Esperá unos minutos y probá de nuevo.';
const MENSAJE_NUMERO_INVALIDO =
  'No pudimos mandar el código a ese número. Revisalo y corregilo si hace falta.';

interface RespuestaChequeoBird {
  success: boolean;
  reason: 'incorrect_code' | 'expired' | 'attempts_exhausted' | string | null;
  attempts_remaining: number | null;
}

function urlBird(ruta: string): string {
  const region = process.env['BIRD_REGION'] ?? 'us1';
  return `https://${region}.platform.bird.com/v1/verify/verifications${ruta}`;
}

async function pedirABird(clave: string, ruta: string, cuerpo: unknown): Promise<Response> {
  return fetch(urlBird(ruta), {
    method: 'POST',
    headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
}

// Un 429 de Bird es el tope de 5 envíos por número por hora (o de 10 chequeos por minuto): se le
// pasa al cliente como 429. Un 422 al enviar es un número que Bird no acepta. El resto (402 sin
// saldo, 401 clave inválida, 5xx) se registra y el cliente ve un error genérico.
async function errorDeBird(respuesta: Response, accion: string): Promise<ErrorApi | Error> {
  if (respuesta.status === 429) return ErrorApi.demasiadasPeticiones(MENSAJE_DEMASIADOS);
  const detalle = await respuesta.text().catch(() => '');
  if (respuesta.status === 422 && accion === 'enviar') {
    return ErrorApi.reglaNegocio(MENSAJE_NUMERO_INVALIDO, [
      { campo: 'telefono', mensaje: MENSAJE_NUMERO_INVALIDO },
    ]);
  }
  return new Error(`Bird respondió ${respuesta.status} al ${accion} el código: ${detalle}`);
}

export function proveedorBird(clave: string): ProveedorVerificacion {
  return {
    async enviar(celular) {
      const respuesta = await pedirABird(clave, '', {
        to: { phone_number: celular },
        options: { channels: CANALES, language: 'es', code_length: LARGO_DEL_CODIGO },
      });
      if (!respuesta.ok) throw await errorDeBird(respuesta, 'enviar');
    },

    async chequear(celular, codigo) {
      const respuesta = await pedirABird(clave, '/check', {
        to: { phone_number: celular },
        code: codigo,
      });
      // 404: no hay verificación en curso para ese número (venció, se agotaron los intentos o ya
      // se usó). Para el cliente es lo mismo: tiene que pedir otro código.
      if (respuesta.status === 404) return { estado: 'vencido' };
      if (!respuesta.ok) throw await errorDeBird(respuesta, 'chequear');

      const cuerpo = (await respuesta.json()) as RespuestaChequeoBird;
      if (cuerpo.success) return { estado: 'verificado' };
      if (cuerpo.reason === 'attempts_exhausted') return { estado: 'agotado' };
      if (cuerpo.reason === 'incorrect_code') {
        return { estado: 'incorrecto', intentosRestantes: cuerpo.attempts_remaining };
      }
      return { estado: 'vencido' };
    },
  };
}

// Mismos valores por defecto que Bird: 10 minutos y 5 intentos.
const DURACION_MS = 10 * 60 * 1000;
const INTENTOS = 5;

interface CodigoLocal {
  codigo: string;
  venceEn: number;
  intentosRestantes: number;
}

/**
 * Proveedor de desarrollo y de los tests: genera el código, lo guarda en memoria y lo muestra en la
 * consola. `ahora` y `generar` se inyectan en los tests.
 */
export function proveedorEnConsola(
  ahora: () => number = Date.now,
  generar: () => string = () =>
    String(randomInt(0, 10 ** LARGO_DEL_CODIGO)).padStart(LARGO_DEL_CODIGO, '0'),
  mostrar: (mensaje: string) => void = console.info,
): ProveedorVerificacion {
  const codigos = new Map<string, CodigoLocal>();
  return {
    async enviar(celular) {
      const codigo = generar();
      codigos.set(celular, { codigo, venceEn: ahora() + DURACION_MS, intentosRestantes: INTENTOS });
      mostrar(
        `[código de verificación sin enviar: falta BIRD_API_KEY]\nPara: ${celular}\nCódigo: ${codigo}\n`,
      );
    },

    async chequear(celular, codigo) {
      const pendiente = codigos.get(celular);
      if (!pendiente || pendiente.venceEn < ahora()) {
        codigos.delete(celular);
        return { estado: 'vencido' };
      }
      if (pendiente.codigo === codigo) {
        codigos.delete(celular);
        return { estado: 'verificado' };
      }
      pendiente.intentosRestantes -= 1;
      if (pendiente.intentosRestantes <= 0) {
        codigos.delete(celular);
        return { estado: 'agotado' };
      }
      return { estado: 'incorrecto', intentosRestantes: pendiente.intentosRestantes };
    },
  };
}

let enConsola: ProveedorVerificacion | null = null;

/**
 * El proveedor según el entorno: Bird con BIRD_API_KEY; sin clave, el de la consola fuera de
 * producción. En producción, sin clave, es un error: no se puede dejar entrar a nadie sin verificar.
 */
export function proveedorVerificacion(): ProveedorVerificacion {
  const clave = process.env['BIRD_API_KEY'];
  if (clave) return proveedorBird(clave);
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('BIRD_API_KEY es obligatorio en producción');
  }
  enConsola ??= proveedorEnConsola();
  return enConsola;
}
