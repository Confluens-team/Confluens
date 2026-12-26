import type { MedioPago } from '@confluens/shared';
import { ArchiveRestore, Ban, Pencil } from 'lucide-react';
import { useState } from 'react';

import { ListadoConBajas } from '@/components/ListadoConBajas';
import { Cargando } from '@/components/PantallaDeCarga';
import { Button } from '@/components/ui/button';
import { useCambiarEstadoMedioPago, useListadoMediosPago } from '@/hooks/use-pagos';
import { ErrorApiCliente } from '@/lib/api';
import { cn } from '@/lib/utils';

// HU-20: el catálogo de medios de pago, en orden alfabético, con los dados de baja en su propia lista.
// Al cobrar se ofrecen todos los activos (RN-14 desde HU-53). Cada fila se puede modificar (HU-33) y
// dar de baja o reactivar (HU-39 del backlog); la baja pide confirmación.
export function ListadoMediosPago({ onModificar }: { onModificar: (medio: MedioPago) => void }) {
  const { data: medios, isLoading, isError } = useListadoMediosPago();
  const cambiarEstado = useCambiarEstadoMedioPago();
  // El medio cuya baja se está confirmando en su fila.
  const [aDarDeBaja, setADarDeBaja] = useState<number | null>(null);

  function cambiar(medio: MedioPago, activo: boolean) {
    cambiarEstado.mutate({ id: medio.id, activo }, { onSettled: () => setADarDeBaja(null) });
  }

  const activos = medios?.filter((m) => m.activo) ?? [];
  const dadosDeBaja = medios?.filter((m) => !m.activo) ?? [];

  // La misma fila en las dos listas: cambia la acción (dar de baja o reactivar).
  function filaDe(medio: MedioPago) {
    return (
      <li
        key={medio.id}
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 px-3 py-1.5 text-sm',
          !medio.activo && 'text-muted-foreground',
        )}
      >
        <p className="min-w-0 flex-1 font-medium">{medio.nombre}</p>
        {aDarDeBaja === medio.id ? (
          <span className="inline-flex items-center gap-1.5 text-xs">
            ¿Dar de baja?
            <Button
              variant="destructive"
              size="sm"
              disabled={cambiarEstado.isPending}
              onClick={() => cambiar(medio, false)}
            >
              Sí
            </Button>
            <Button variant="outline" size="sm" onClick={() => setADarDeBaja(null)}>
              No
            </Button>
          </span>
        ) : (
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Modificar ${medio.nombre}`}
              title="Modificar"
              onClick={() => onModificar(medio)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={cambiarEstado.isPending}
              aria-label={
                medio.activo ? `Dar de baja ${medio.nombre}` : `Reactivar ${medio.nombre}`
              }
              title={medio.activo ? 'Dar de baja' : 'Reactivar'}
              onClick={() => {
                cambiarEstado.reset();
                if (medio.activo) setADarDeBaja(medio.id);
                else cambiar(medio, true);
              }}
            >
              {medio.activo ? <Ban /> : <ArchiveRestore />}
            </Button>
          </div>
        )}
      </li>
    );
  }

  return (
    <div className="space-y-3">
      {isLoading && <Cargando texto="Cargando…" />}
      {isError && (
        <p className="text-sm text-destructive">No se pudo cargar el catálogo de medios de pago.</p>
      )}
      {cambiarEstado.isError && (
        <p className="text-sm text-destructive">
          {cambiarEstado.error instanceof ErrorApiCliente
            ? cambiarEstado.error.message
            : 'No se pudo cambiar el estado del medio de pago.'}
        </p>
      )}
      {medios && (
        <ListadoConBajas
          id="medios-pago"
          titulo="Catálogo actual"
          aviso="Un medio de pago dado de baja no se ofrece en los cobros nuevos; los pagos ya registrados con él no cambian."
          cantidadDeBajas={dadosDeBaja.length}
          dadosDeBaja={
            dadosDeBaja.length > 0 ? (
              <ul className="divide-y rounded-lg border">{dadosDeBaja.map(filaDe)}</ul>
            ) : (
              <p className="text-sm text-muted-foreground">No hay medios de pago dados de baja.</p>
            )
          }
        >
          {activos.length > 0 ? (
            <ul className="divide-y rounded-lg border">{activos.map(filaDe)}</ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {medios.length === 0
                ? 'Todavía no hay medios de pago registrados.'
                : 'Todos los medios de pago están dados de baja.'}
            </p>
          )}
        </ListadoConBajas>
      )}
    </div>
  );
}
