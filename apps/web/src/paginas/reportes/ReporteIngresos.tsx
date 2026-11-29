import {
  ETIQUETAS_TIPO_EVENTO,
  esquemaFiltrosReporteIngresos,
  hoyEnZonaEventos,
  type ReporteIngresos as Reporte,
} from '@confluens/shared';
import { Download, Info } from 'lucide-react';
import { useState } from 'react';

import { Cargando } from '@/components/PantallaDeCarga';
import { SelectorFecha } from '@/components/SelectorFechaHora';
import { buttonVariants } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { urlDeExportacionIngresos, useReporteIngresos } from '@/hooks/use-reportes';
import { ErrorApiCliente } from '@/lib/api';
import { formatearFechaNumerica } from '@/lib/formato';
import { cn } from '@/lib/utils';

// Con centavos: es un reporte de plata cobrada, no un precio de vidriera.
const FORMATO_IMPORTE = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const pesos = (importe: string) => FORMATO_IMPORTE.format(Number(importe));
const pagos = (cantidad: number) => (cantidad === 1 ? '1 pago' : `${cantidad} pagos`);

// Por defecto, el mes en curso hasta hoy.
function periodoInicial() {
  const hoy = hoyEnZonaEventos();
  return { desde: `${hoy.slice(0, 8)}01`, hasta: hoy };
}

function Indicador({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-card p-4 ring-1 ring-border">
      <span className="text-sm font-medium text-muted-foreground">{titulo}</span>
      <span className="font-serif text-2xl font-semibold text-bordo tabular-nums">{valor}</span>
      <span className="text-xs text-muted-foreground">{detalle}</span>
    </div>
  );
}

// Una fila de un agrupamiento, con una barra proporcional al mayor total del grupo.
function FilaDeGrupo({
  nombre,
  total,
  cantidadPagos,
  maximo,
}: {
  nombre: string;
  total: string;
  cantidadPagos: number;
  maximo: number;
}) {
  const ancho =
    maximo > 0 ? Math.max((Number(total) / maximo) * 100, Number(total) > 0 ? 2 : 0) : 0;
  return (
    <li className="space-y-1.5 py-2.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{nombre}</span>
        <span className="text-right tabular-nums">
          <span className="font-semibold">{pesos(total)}</span>
          <span className="ml-2 text-xs text-muted-foreground">{pagos(cantidadPagos)}</span>
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-muted" aria-hidden>
        <div className="h-1.5 rounded-full bg-dorado" style={{ width: `${ancho}%` }} />
      </div>
    </li>
  );
}

function Agrupamiento({
  titulo,
  filas,
  aclaracion,
}: {
  titulo: string;
  filas: { clave: string; nombre: string; total: string; cantidadPagos: number }[];
  aclaracion?: string;
}) {
  const maximo = Math.max(0, ...filas.map((fila) => Number(fila.total)));
  return (
    <section className="space-y-1 rounded-xl p-4 ring-1 ring-border">
      <h3 className="font-medium">{titulo}</h3>
      {aclaracion && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" /> {aclaracion}
        </p>
      )}
      {filas.length === 0 ? (
        <p className="py-2 text-sm text-muted-foreground">Sin pagos en el período.</p>
      ) : (
        <ul className="divide-y">
          {filas.map(({ clave, ...fila }) => (
            <FilaDeGrupo key={clave} {...fila} maximo={maximo} />
          ))}
        </ul>
      )}
    </section>
  );
}

function DetalleDePagos({ reporte }: { reporte: Reporte }) {
  if (reporte.pagos.length === 0) return null;
  return (
    <section className="space-y-2">
      <h3 className="font-medium">Pagos del período</h3>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-[0.65rem] tracking-[0.15em] text-muted-foreground uppercase">
              <th className="px-3 py-2 font-semibold">Fecha</th>
              <th className="px-3 py-2 font-semibold">Evento</th>
              <th className="px-3 py-2 font-semibold">Salones</th>
              <th className="px-3 py-2 font-semibold">Medio</th>
              <th className="px-3 py-2 text-right font-semibold">Monto</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {reporte.pagos.map((pago) => (
              <tr key={pago.id}>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                  {formatearFechaNumerica(pago.fecha)}
                </td>
                <td className="px-3 py-2">
                  <span className="font-medium">{pago.cliente}</span>
                  <span className="block text-xs text-muted-foreground">
                    #{pago.eventoId} · {ETIQUETAS_TIPO_EVENTO[pago.tipoEvento]}
                  </span>
                </td>
                <td className="px-3 py-2 text-muted-foreground">
                  {pago.salones.length > 0 ? pago.salones.join(', ') : 'Sin salón'}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{pago.medioPago}</td>
                <td className="px-3 py-2 text-right font-medium whitespace-nowrap tabular-nums">
                  {pesos(pago.monto)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * HU-21 del backlog: reporte de ingresos, en Configuración de negocio, solo para el GG y el ADM (la
 * API se lo niega al resto). Cuenta los pagos vigentes por su fecha; por salón, cada pago suma entero
 * en cada salón del evento (decisiones del 29/11/2026, en reporte-ingresos.esquema.ts de shared).
 */
export function ReporteIngresos() {
  const [periodo, setPeriodo] = useState(periodoInicial);
  const validacion = esquemaFiltrosReporteIngresos.safeParse(periodo);
  const {
    data: reporte,
    isLoading,
    isError,
    error,
    isFetching,
  } = useReporteIngresos(periodo, validacion.success);
  const errorDelPeriodo = validacion.success ? null : validacion.error.issues[0]?.message;
  // La aclaración solo hace falta si algún pago es de un evento con varios salones: ahí la suma por
  // salón supera el total.
  const varios = reporte?.pagos.some((pago) => pago.salones.length > 1) ?? false;

  return (
    <div className="space-y-5 p-5">
      <div className="max-w-2xl">
        <h2 className="text-lg font-medium">Reporte de ingresos</h2>
        <p className="text-sm text-muted-foreground">
          Lo cobrado en el período, por tipo de evento y por salón. Cuenta los pagos por su fecha;
          los anulados no suman. Los montos son lo que entregó el cliente, con IVA si el presupuesto
          lleva factura.
        </p>
      </div>

      <section className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[0_1_12rem] space-y-1.5">
          <Label htmlFor="ingresos-desde">Desde</Label>
          <SelectorFecha
            id="ingresos-desde"
            value={periodo.desde}
            onChange={(desde) => desde && setPeriodo((actual) => ({ ...actual, desde }))}
          />
        </div>
        <div className="min-w-0 flex-[0_1_12rem] space-y-1.5">
          <Label htmlFor="ingresos-hasta">Hasta</Label>
          <SelectorFecha
            id="ingresos-hasta"
            value={periodo.hasta}
            diaMinimo={periodo.desde}
            onChange={(hasta) => hasta && setPeriodo((actual) => ({ ...actual, hasta }))}
          />
        </div>
        <a
          href={validacion.success ? urlDeExportacionIngresos(periodo) : undefined}
          download={`ingresos-${periodo.desde}-a-${periodo.hasta}.csv`}
          aria-disabled={!validacion.success || reporte?.cantidadPagos === 0}
          className={cn(
            buttonVariants({ variant: 'outline' }),
            (!validacion.success || reporte?.cantidadPagos === 0) &&
              'pointer-events-none opacity-50',
          )}
        >
          <Download /> Exportar CSV
        </a>
      </section>

      {errorDelPeriodo && <p className="text-sm text-destructive">{errorDelPeriodo}</p>}
      {isLoading && <Cargando texto="Calculando…" />}
      {isError && (
        <p className="text-sm text-destructive">
          {error instanceof ErrorApiCliente ? error.message : 'No se pudo generar el reporte.'}
        </p>
      )}

      {reporte && validacion.success && (
        <div className={cn('space-y-5', isFetching && 'opacity-60 transition-opacity')}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Indicador
              titulo="Total cobrado"
              valor={pesos(reporte.total)}
              detalle={`${formatearFechaNumerica(reporte.desde)} al ${formatearFechaNumerica(reporte.hasta)}`}
            />
            {reporte.porTipo.map((grupo) => (
              <Indicador
                key={grupo.tipo}
                titulo={ETIQUETAS_TIPO_EVENTO[grupo.tipo]}
                valor={pesos(grupo.total)}
                detalle={pagos(grupo.cantidadPagos)}
              />
            ))}
          </div>

          <Agrupamiento
            titulo="Por salón"
            filas={reporte.porSalon.map((s) => ({
              clave: String(s.salonId ?? 'sin-salon'),
              nombre: s.salon,
              total: s.total,
              cantidadPagos: s.cantidadPagos,
            }))}
            aclaracion={
              varios
                ? 'Un pago de un evento con varios salones suma entero en cada uno, así que la suma por salón puede superar el total.'
                : undefined
            }
          />

          <DetalleDePagos reporte={reporte} />
        </div>
      )}
    </div>
  );
}
