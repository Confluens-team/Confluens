import {
  hoyEnZonaEventos,
  porcentajeDelDia,
  porcentajesDelServicio,
  proyectarPrecioPorMeses,
} from '@confluens/shared';

import { type CambioAuditado, registrarAuditorias } from '../lib/auditoria.js';
import { prisma } from '../lib/prisma.js';
import { obtenerTramosIncremento } from '../modulos/presupuestos/presupuestos.repositorio.js';
import { marcarPreciosDesactualizados } from '../modulos/presupuestos/presupuestos.servicio.js';

// El día 1 de un mes (YYYY-MM-01) sumándole `meses` al de `dia`.
function primerDiaMas(dia: string, meses: number): string {
  const [anio = 0, mes = 0] = dia.split('-').map(Number);
  const indice = anio * 12 + (mes - 1) + meses;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}-01`;
}

/**
 * RN-10 (S-10): los meses cuyo incremento falta aplicar, como YYYY-MM-01, del más viejo al de hoy.
 * Si la API estuvo apagada, son todos los que hay desde el último aplicado. La primera vez (ninguno
 * aplicado) es solo el mes en curso: los precios cargados hasta entonces se toman como del mes
 * anterior (Franco, 01/12/2026).
 */
export function mesesPendientes(ultimoAplicado: string | null, hoy: string): string[] {
  const actual = primerDiaMas(hoy, 0);
  if (ultimoAplicado === null) return [actual];
  const meses: string[] = [];
  for (let mes = primerDiaMas(ultimoAplicado, 1); mes <= actual; mes = primerDiaMas(mes, 1)) {
    meses.push(mes);
  }
  return meses;
}

/**
 * RN-10 (S-10): el día 1 de cada mes el tarifario sube solo. Cada servicio propio sube con su
 * porcentaje propio si tiene (HU-34) o con el general del tramo vigente ese día; los salones, con
 * el general; los tercerizados no se tocan. Cada precio que cambia queda en la auditoría a nombre
 * del Sistema, y después se marcan los Estimado de eventos EnConsulta cuyos precios cambiarían
 * (Franco, 10/12/2026). La proyección de RN-13 cuenta un mes menos y el precio de lista ya trae ese
 * mes, con el mismo redondeo mes por mes, así que en general el total no cambia y no se marca nada.
 *
 * Todo en una transacción: el mes se anota primero en IncrementoAplicado, y si otra ejecución ya
 * lo anotó la clave primaria la frena y no se aplica dos veces. Devuelve los meses aplicados.
 */
export async function aplicarIncrementoMensual(ahora: Date = new Date()): Promise<string[]> {
  return prisma.$transaction(
    async (tx) => {
      const ultimo = await tx.incrementoAplicado.findFirst({ orderBy: { mes: 'desc' } });
      const meses = mesesPendientes(
        ultimo?.mes.toISOString().slice(0, 10) ?? null,
        hoyEnZonaEventos(ahora),
      );
      if (meses.length === 0) return [];

      await tx.incrementoAplicado.createMany({
        data: meses.map((mes) => ({ mes: new Date(`${mes}T00:00:00.000Z`) })),
      });
      const tramos = await obtenerTramosIncremento(tx);
      const generales = meses.map((mes) => porcentajeDelDia(tramos, mes));
      const cambios: CambioAuditado[] = [];

      const servicios = await tx.servicio.findMany({
        where: { tercerizado: false, precio: { not: null } },
        select: { id: true, precio: true, porcentajeIncremento: true },
      });
      for (const servicio of servicios) {
        const anterior = servicio.precio!.toFixed(2);
        const precio = proyectarPrecioPorMeses(
          anterior,
          porcentajesDelServicio(generales, servicio.porcentajeIncremento?.toFixed(2)),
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
      return meses;
    },
    // Como el control de vigencia, corre al levantar la API, cuando Neon suele estar dormido; y
    // revisar todas las consultas puede llevar unos segundos.
    { maxWait: 20_000, timeout: 60_000 },
  );
}
