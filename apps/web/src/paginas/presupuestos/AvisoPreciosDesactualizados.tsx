import type { ConsultaDetallada } from '@confluens/shared';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useDecidirPrecios } from '@/hooks/use-presupuestos';
import { ErrorApiCliente } from '@/lib/api';
import { formatearFechaNumerica, formatearPesos } from '@/lib/formato';

// Franco, 10/12/2026: un cambio del catálogo (el precio de un servicio o de un salón, los tramos o el
// aumento del día 1) ya no recalcula solo los presupuestos en consulta. La consulta que quedó con los
// precios anteriores lo avisa, y el Responsable de Eventos ve el comparativo y elige: recalcular con
// los precios de hoy o mantener los anteriores, según el cambio y el cliente. Con seña no aparece:
// los precios ya no cambian.
export function AvisoPreciosDesactualizados({
  consulta,
  sinGuardar,
  onRecalculada,
}: {
  consulta: ConsultaDetallada;
  // Hay cambios sin guardar en la pantalla: recalcular los pisaría, así que primero se guardan o se
  // descartan.
  sinGuardar: boolean;
  // El presupuesto ya tiene los precios nuevos: la pantalla vuelve a cargarse con ellos.
  onRecalculada: (consulta: ConsultaDetallada) => void;
}) {
  const decidir = useDecidirPrecios(consulta.id);
  const [abierto, setAbierto] = useState(false);
  // El aviso que ya se decidió se oculta enseguida, sin esperar a que la consulta se vuelva a pedir;
  // uno nuevo (otro cambio del catálogo, otra fecha) se muestra.
  const [decidido, setDecidido] = useState<string | null>(null);
  const aviso = consulta.preciosDesactualizados;

  if (!aviso || decidido === aviso.desde) return null;

  const variosDias = consulta.dias.length > 1;
  const numeroDeDia = (diaId: number) => consulta.dias.findIndex((dia) => dia.id === diaId) + 1;
  const sube = Number(aviso.totalNuevo) >= Number(aviso.totalActual);

  function elegir(accion: 'recalcular' | 'mantener') {
    decidir.mutate(
      { accion },
      {
        onSuccess: (resultado) => {
          setAbierto(false);
          setDecidido(aviso!.desde);
          if (accion === 'recalcular') onRecalculada(resultado);
        },
      },
    );
  }

  return (
    <>
      <div
        role="status"
        className="flex flex-col gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-300 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2">
          <RefreshCw className="mt-0.5 size-4 shrink-0 text-amber-700" />
          <p>
            <strong>Este presupuesto quedó con los precios anteriores.</strong> El{' '}
            {formatearFechaNumerica(aviso.desde.slice(0, 10))} cambiaron precios del catálogo: con
            los de hoy el total pasa de {formatearPesos(aviso.totalActual)} a{' '}
            {formatearPesos(aviso.totalNuevo)}, sin IVA.
          </p>
        </div>
        <Button type="button" size="sm" className="shrink-0" onClick={() => setAbierto(true)}>
          Ver y decidir
        </Button>
      </div>

      <Dialog.Root open={abierto} onOpenChange={setAbierto}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-card p-6 shadow-xl">
            <Dialog.Title className="flex items-center gap-2 text-lg font-semibold text-bordo">
              <RefreshCw className="size-5 text-amber-700" /> Precios anteriores y de hoy
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-sm text-muted-foreground">
              Lo que cambia si recalculás con los precios de hoy. Si mantenés los anteriores, el
              presupuesto queda como está y el aviso vuelve solo con otro cambio de precios.
            </Dialog.Description>

            <div className="mt-4 overflow-x-auto rounded-xl ring-1 ring-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Concepto</th>
                    <th className="px-3 py-2 text-right font-medium">Cant.</th>
                    <th className="px-3 py-2 text-right font-medium">Anterior</th>
                    <th className="px-3 py-2 text-right font-medium">Hoy</th>
                  </tr>
                </thead>
                <tbody>
                  {aviso.lineas.map((linea, indice) => (
                    <tr key={`${linea.diaId}-${indice}`} className="border-t border-border">
                      <td className="px-3 py-2">
                        {linea.descripcion}
                        {variosDias && (
                          <span className="block text-xs text-muted-foreground">
                            Día {numeroDeDia(linea.diaId)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{linea.cantidad}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                        {formatearPesos(linea.subtotalAnterior)}
                      </td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums">
                        {formatearPesos(linea.subtotalNuevo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-border bg-muted/40 font-semibold">
                    <td className="px-3 py-2" colSpan={2}>
                      Total sin IVA
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                      {formatearPesos(aviso.totalActual)}
                    </td>
                    <td
                      className={`px-3 py-2 text-right tabular-nums ${sube ? 'text-amber-800' : 'text-emerald-700'}`}
                    >
                      {formatearPesos(aviso.totalNuevo)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="mt-3 text-xs text-muted-foreground">
              Recalcular reinicia los 10 días de vigencia. Si ya le mandaste el PDF al cliente, la
              consulta te va a pedir que lo reenvíes. Un precio que ajustaste a mano en una línea
              del catálogo vuelve al de hoy.
            </p>
            {sinGuardar && (
              <p className="mt-2 text-xs font-medium text-amber-900">
                Tenés cambios sin guardar: guardalos o descartalos antes de recalcular.
              </p>
            )}
            {decidir.isError && (
              <p className="mt-2 text-sm text-destructive">
                {decidir.error instanceof ErrorApiCliente
                  ? decidir.error.message
                  : 'No se pudo guardar la decisión.'}
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={decidir.isPending}
                onClick={() => elegir('mantener')}
              >
                Mantener precios anteriores
              </Button>
              <Button
                type="button"
                disabled={decidir.isPending || sinGuardar}
                onClick={() => elegir('recalcular')}
              >
                Recalcular con los de hoy
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
