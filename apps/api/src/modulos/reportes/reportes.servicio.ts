import type {
  FiltrosReporteIngresos,
  IngresosPorSalon,
  PagoDelReporte,
  ReporteIngresos,
  TipoEvento,
} from '@confluens/shared';

import { Prisma } from '../../generated/prisma/client.js';
import type { PagoDelPeriodo, ReportesRepositorio } from './reportes.repositorio.js';
import * as repositorioReal from './reportes.repositorio.js';

// HU-21 del backlog: reporte de ingresos. Las reglas del cálculo están comentadas en
// packages/shared/src/esquemas/reporte-ingresos.esquema.ts.

const TIPOS: TipoEvento[] = ['Corporativo', 'Social'];
export const SIN_SALON = 'Sin salón';

type Acumulado = { total: Prisma.Decimal; cantidadPagos: number };
const vacio = (): Acumulado => ({ total: new Prisma.Decimal(0), cantidadPagos: 0 });
const sumar = (acumulado: Acumulado, monto: Prisma.Decimal) => {
  acumulado.total = acumulado.total.plus(monto);
  acumulado.cantidadPagos += 1;
};

const nombreDelCliente = ({ nombre, apellido }: { nombre: string; apellido: string | null }) =>
  apellido ? `${nombre} ${apellido}` : nombre;

// Los salones de un evento sin repetir: un salón que el evento usa en varios días cuenta una vez.
function salonesDelEvento(pago: PagoDelPeriodo) {
  const porId = new Map<number, string>();
  for (const { salon } of pago.evento.salones) porId.set(salon.id, salon.nombre);
  return [...porId].map(([id, nombre]) => ({ id, nombre }));
}

/** Arma el reporte con los pagos vigentes del período. Función pura sobre lo que trae el repo. */
export function armarReporte(
  { desde, hasta }: FiltrosReporteIngresos,
  pagos: PagoDelPeriodo[],
): ReporteIngresos {
  const total = vacio();
  const porTipo = new Map<TipoEvento, Acumulado>(TIPOS.map((tipo) => [tipo, vacio()]));
  const porSalon = new Map<number | null, Acumulado & { salon: string }>();
  const detalle: PagoDelReporte[] = [];

  for (const pago of pagos) {
    const monto = new Prisma.Decimal(pago.monto);
    sumar(total, monto);
    sumar(porTipo.get(pago.evento.tipo)!, monto);

    const salones = salonesDelEvento(pago);
    // Entero en cada salón (decisión del 29/11/2026): la suma por salón puede superar el total.
    const destinos = salones.length > 0 ? salones : [{ id: null, nombre: SIN_SALON }];
    for (const { id, nombre } of destinos) {
      if (!porSalon.has(id)) porSalon.set(id, { ...vacio(), salon: nombre });
      sumar(porSalon.get(id)!, monto);
    }

    detalle.push({
      id: pago.id,
      fecha: pago.fecha.toISOString().slice(0, 10),
      monto: monto.toFixed(2),
      medioPago: pago.medioPago.nombre,
      eventoId: pago.evento.id,
      cliente: nombreDelCliente(pago.evento.cliente),
      tipoEvento: pago.evento.tipo,
      salones: salones.map((s) => s.nombre),
    });
  }

  const salonesOrdenados: IngresosPorSalon[] = [...porSalon]
    .map(([salonId, acumulado]) => ({
      salonId,
      salon: acumulado.salon,
      total: acumulado.total.toFixed(2),
      cantidadPagos: acumulado.cantidadPagos,
    }))
    // De mayor a menor total y, a igual total, por nombre; «Sin salón» siempre al final.
    .sort((a, b) => {
      if ((a.salonId === null) !== (b.salonId === null)) return a.salonId === null ? 1 : -1;
      const diferencia = new Prisma.Decimal(b.total).comparedTo(a.total);
      return diferencia !== 0 ? diferencia : a.salon.localeCompare(b.salon, 'es');
    });

  return {
    desde,
    hasta,
    total: total.total.toFixed(2),
    cantidadPagos: total.cantidadPagos,
    porTipo: TIPOS.map((tipo) => {
      const acumulado = porTipo.get(tipo)!;
      return { tipo, total: acumulado.total.toFixed(2), cantidadPagos: acumulado.cantidadPagos };
    }),
    porSalon: salonesOrdenados,
    pagos: detalle,
  };
}

export async function generarReporteIngresos(
  filtros: FiltrosReporteIngresos,
  repo: ReportesRepositorio = repositorioReal,
): Promise<ReporteIngresos> {
  const pagos = await repo.listarPagosDelPeriodo(filtros.desde, filtros.hasta);
  return armarReporte(filtros, pagos);
}

// ── Exportar ─────────────────────────────────────────────────────────────────────────────────

// Mismo criterio que la exportación de la auditoría: comillas solo cuando hacen falta.
const celdaCsv = (valor: unknown) => {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  return /[",\n;]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

/** Los pagos del período en CSV, un renglón por pago, con el monto con punto decimal. */
export async function exportarReporteIngresos(
  filtros: FiltrosReporteIngresos,
  repo: ReportesRepositorio = repositorioReal,
): Promise<string> {
  const { pagos } = await generarReporteIngresos(filtros, repo);
  const encabezado = ['fecha', 'evento', 'cliente', 'tipo', 'salones', 'medioPago', 'monto'];
  const lineas = pagos.map((pago) =>
    [
      pago.fecha,
      pago.eventoId,
      pago.cliente,
      pago.tipoEvento,
      pago.salones.length > 0 ? pago.salones.join(' / ') : SIN_SALON,
      pago.medioPago,
      pago.monto,
    ]
      .map(celdaCsv)
      .join(','),
  );
  return [encabezado.join(','), ...lineas].join('\n');
}
