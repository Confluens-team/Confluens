import {
  type AumentoGeneral,
  aumentosEntre,
  hoyEnZonaEventos,
  porcentajesDelServicio,
  porcentajesGenerales,
  proyectarPrecioPorMeses,
  type TramoDeIncremento,
} from '@confluens/shared';

import { type CambioAuditado, registrarAuditorias } from '../lib/auditoria.js';
import { prisma } from '../lib/prisma.js';
import { obtenerTramosIncremento } from '../modulos/presupuestos/presupuestos.repositorio.js';
import { marcarPreciosDesactualizados } from '../modulos/presupuestos/presupuestos.servicio.js';

/**
 * RN-10 (S-10): los aumentos que faltan aplicar, del más viejo al de hoy. Si la API estuvo apagada,
 * son todos los que hay desde el último aplicado. La primera vez (ninguno aplicado) son los del mes
 * en curso: los precios cargados hasta entonces se toman como del mes anterior (Franco, 01/12/2026).
 *
 * No se aplican los anteriores al día en que se guardaron los tramos (`guardadosEl`): cargar un tramo
 * que empezó hace unos días no sube los precios para atrás, el primer aumento es el del mes
 * siguiente. Uno que empieza ese mismo día sí se aplica.
 */
export function aumentosPendientes(
  tramos: readonly TramoDeIncremento[],
  ultimoAplicado: string | null,
  guardadosEl: string | null,
  hoy: string,
): AumentoGeneral[] {
  const despuesDe = ultimoAplicado ?? `${hoy.slice(0, 7)}-00`;
  return aumentosEntre(tramos, despuesDe, hoy).filter(
    ({ fecha }) => guardadosEl === null || fecha >= guardadosEl,
  );
}

/**
 * RN-10 (S-10): el tarifario sube solo el día que empieza cada tramo y ese mismo día de cada mes.
 * Cada servicio propio sube con el porcentaje del tramo, o con el suyo si tiene (HU-34), una vez por
 * mes; los salones, con el del tramo; los tercerizados no se tocan. Cada precio que cambia queda en
 * la auditoría a nombre del Sistema, y después se marcan los Estimado de eventos EnConsulta cuyos
 * precios cambiarían (Franco, 10/12/2026). La proyección de RN-13 cuenta un aumento menos y el precio de lista ya
 * lo trae, con el mismo redondeo, así que en general el total no cambia y no se marca nada.
 *
 * Todo en una transacción: la fecha se anota primero en IncrementoAplicado, y si otra ejecución ya
 * lo anotó la clave primaria la frena y no se aplica dos veces. Devuelve las fechas aplicadas. La
 * columna se llama `mes` porque antes el aumento era siempre el día 1; guarda la fecha del aumento.
 */
export async function aplicarIncrementoMensual(ahora: Date = new Date()): Promise<string[]> {
  return prisma.$transaction(
    async (tx) => {
      const ultimo = await tx.incrementoAplicado.findFirst({ orderBy: { mes: 'desc' } });
      const guardado = await tx.tramoIncremento.findFirst({ orderBy: { creadoEn: 'desc' } });
      const tramos = await obtenerTramosIncremento(tx);
      const aumentos = aumentosPendientes(
        tramos,
        ultimo?.mes.toISOString().slice(0, 10) ?? null,
        guardado ? hoyEnZonaEventos(guardado.creadoEn) : null,
        hoyEnZonaEventos(ahora),
      );
      if (aumentos.length === 0) return [];

      await tx.incrementoAplicado.createMany({
        data: aumentos.map(({ fecha }) => ({ mes: new Date(`${fecha}T00:00:00.000Z`) })),
      });
      const generales = porcentajesGenerales(aumentos);
      const cambios: CambioAuditado[] = [];

      const servicios = await tx.servicio.findMany({
        where: { tercerizado: false, precio: { not: null } },
        select: { id: true, precio: true, porcentajeIncremento: true },
      });
      for (const servicio of servicios) {
        const anterior = servicio.precio!.toFixed(2);
        const precio = proyectarPrecioPorMeses(
          anterior,
          porcentajesDelServicio(aumentos, servicio.porcentajeIncremento?.toFixed(2)),
        );
        if (precio === anterior) continue;
        await tx.servicio.update({ where: { id: servicio.id }, data: { precio } });
        cambios.push({
          usuarioId: null,
          entidad: 'Servicio',
          entidadId: servicio.id,
          anterior: { precio: anterior },
          nuevo: { precio },
        });
      }

      const salones = await tx.salon.findMany({
        select: { id: true, precioJornadaCompleta: true, precioMediaJornada: true },
      });
      for (const salon of salones) {
        const anterior = {
          precioJornadaCompleta: salon.precioJornadaCompleta.toFixed(2),
          precioMediaJornada: salon.precioMediaJornada.toFixed(2),
        };
        const nuevo = {
          precioJornadaCompleta: proyectarPrecioPorMeses(anterior.precioJornadaCompleta, generales),
          precioMediaJornada: proyectarPrecioPorMeses(anterior.precioMediaJornada, generales),
        };
        if (
          nuevo.precioJornadaCompleta === anterior.precioJornadaCompleta &&
          nuevo.precioMediaJornada === anterior.precioMediaJornada
        ) {
          continue;
        }
        await tx.salon.update({ where: { id: salon.id }, data: nuevo });
        cambios.push({ usuarioId: null, entidad: 'Salon', entidadId: salon.id, anterior, nuevo });
      }

      await registrarAuditorias(tx, cambios);
      await marcarPreciosDesactualizados(tramos, tx);
      return aumentos.map(({ fecha }) => fecha);
    },
    // Como el control de vigencia, corre al levantar la API, cuando Neon suele estar dormido; y
    // revisar todas las consultas puede llevar unos segundos.
    { maxWait: 20_000, timeout: 60_000 },
  );
}
