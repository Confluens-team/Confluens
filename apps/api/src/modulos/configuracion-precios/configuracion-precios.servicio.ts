import type {
  ActualizarConfiguracionPrecios,
  ConfiguracionPrecios,
  TramoDeIncremento,
} from '@confluens/shared';

import { aplicarIncrementoMensual } from '../../trabajos/incremento-mensual.trabajo.js';
import { marcarPreciosDesactualizados } from '../presupuestos/presupuestos.servicio.js';
import * as repositorioReal from './configuracion-precios.repositorio.js';
import type { ConfiguracionPreciosRepositorio } from './configuracion-precios.repositorio.js';

type Fila = Awaited<ReturnType<ConfiguracionPreciosRepositorio['obtenerTramos']>>[number];

function mapear(fila: Fila): ConfiguracionPrecios['tramos'][number] {
  return {
    id: fila.id,
    desde: fila.desde.toISOString().slice(0, 10),
    hasta: fila.hasta?.toISOString().slice(0, 10) ?? null,
    porcentaje: fila.porcentaje.toFixed(2),
  };
}

const deLaApi = ({ desde, hasta, porcentaje }: ConfiguracionPrecios['tramos'][number]) =>
  ({ desde, hasta, porcentaje }) satisfies TramoDeIncremento;

/**
 * Los tramos del porcentaje general (HU-34). La migración crea el primero; sin ninguno (una base
 * armada a mano) se responde un tramo de 0% desde hoy, que no proyecta nada (RN-13).
 */
export async function obtenerConfiguracion(
  repo: ConfiguracionPreciosRepositorio = repositorioReal,
): Promise<ConfiguracionPrecios> {
  const [filas, actualizadoEn] = await Promise.all([
    repo.obtenerTramos(),
    repo.ultimaActualizacion(),
  ]);
  if (filas.length === 0) {
    return {
      tramos: [
        { id: 0, desde: new Date().toISOString().slice(0, 10), hasta: null, porcentaje: '0.00' },
      ],
      actualizadoEn: null,
    };
  }
  return { tramos: filas.map(mapear), actualizadoEn: actualizadoEn?.toISOString() ?? null };
}

/**
 * RN-10 (HU-34): el personal reemplaza los tramos del porcentaje general y, si quiere, pasa al
 * general servicios que tenían porcentaje propio. En la misma transacción se marcan los
 * presupuestos Estimado de eventos EnConsulta que con los tramos nuevos cambiarían de precio, para
 * que el Responsable de Eventos decida si los recalcula (Franco, 10/12/2026). Los Confirmado quedan
 * congelados y los Expirado esperan a que se les cambie la fecha (dominio.md, «Recálculo»). Que los
 * tramos sean consecutivos ya lo controló el esquema.
 *
 * Un tramo que empieza hoy sube el tarifario hoy (S-10): se aplica apenas se guardan los tramos, sin
 * esperar a la revisión de cada hora. Si falla, el cambio ya está guardado y lo reintenta esa revisión.
 */
export async function guardarConfiguracion(
  datos: ActualizarConfiguracionPrecios,
  repo: ConfiguracionPreciosRepositorio = repositorioReal,
  marcar: typeof marcarPreciosDesactualizados = marcarPreciosDesactualizados,
  aplicar: typeof aplicarIncrementoMensual = aplicarIncrementoMensual,
): Promise<ConfiguracionPrecios> {
  const guardada = await repo.enTransaccion(async (tx) => {
    const filas = await repo.reemplazarTramos(datos.tramos, tx);
    await repo.pasarServiciosAlGeneral(datos.serviciosAlGeneral, tx);
    const tramos = filas.map(mapear);
    await marcar(tramos.map(deLaApi), tx);
    return { tramos, actualizadoEn: filas[0]?.creadoEn.toISOString() ?? null };
  });
  await aplicar().catch((error: unknown) => {
    console.error('Error al aplicar el incremento mensual al guardar los tramos:', error);
  });
  return guardada;
}
