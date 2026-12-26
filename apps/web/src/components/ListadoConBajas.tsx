import { ChevronDown, ChevronLeft, Info } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { cn } from '@/lib/utils';

// Un listado de la configuración del negocio (servicios, medios de pago, personal) con sus dados de
// baja aparte. La lista principal muestra solo los activos; los dados de baja arrancan cerrados y se
// abren desde un botón que no se mueve de lugar. `aviso` dice qué implica una baja y queda siempre a
// la vista, así la confirmación de cada fila solo pregunta.
export function ListadoConBajas({
  id,
  titulo,
  aviso,
  filtros,
  cantidadDeBajas,
  dadosDeBaja,
  bajasAngostas = false,
  children,
}: {
  // Prefijo de los id del listado: relaciona cada lista con su título.
  id: string;
  titulo: string;
  aviso: string;
  // Van a la izquierda del botón de los dados de baja y alcanzan a las dos listas.
  filtros?: ReactNode;
  cantidadDeBajas: number;
  dadosDeBaja: ReactNode;
  // Para una lista principal con varias columnas: le deja más ancho con los dados de baja abiertos.
  bajasAngostas?: boolean;
  children: ReactNode;
}) {
  const [verDadosDeBaja, setVerDadosDeBaja] = useState(false);

  return (
    <div className="space-y-3">
      <p className="flex items-start gap-2.5 rounded-lg border border-dorado bg-dorado/15 px-4 py-3 text-sm font-medium">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-dorado" />
        {aviso}
      </p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id={`${id}-activos`} className="py-1.5 text-lg font-medium">
          {titulo}
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          {filtros}
          <h2 id={`${id}-bajas`} className="text-lg font-medium">
            <button
              type="button"
              aria-expanded={verDadosDeBaja}
              aria-controls={`${id}-lista-bajas`}
              onClick={() => setVerDadosDeBaja((ver) => !ver)}
              className="flex items-center gap-2 rounded-lg border px-3 py-1.5 whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <ChevronDown
                aria-hidden
                className={cn('size-5 shrink-0 xl:hidden', verDadosDeBaja && 'rotate-180')}
              />
              <ChevronLeft
                aria-hidden
                className={cn('hidden size-5 shrink-0 xl:block', verDadosDeBaja && 'rotate-180')}
              />
              <span>
                Dados de baja <span className="text-muted-foreground">({cantidadDeBajas})</span>
              </span>
            </button>
          </h2>
        </div>
      </div>
      {/* En pantallas anchas los dados de baja se abren al costado, de derecha a izquierda, y
          cerrados le ceden todo el ancho a la lista principal; en las angostas se abren arriba de
          ella, junto a su botón. */}
      <div className="flex flex-col xl:flex-row">
        <section aria-labelledby={`${id}-activos`} className="min-w-0 flex-1">
          {children}
        </section>
        <section
          id={`${id}-lista-bajas`}
          aria-labelledby={`${id}-bajas`}
          className={cn(
            'max-xl:order-first xl:shrink-0 xl:overflow-hidden xl:transition-[width] xl:duration-300 motion-reduce:transition-none',
            verDadosDeBaja ? (bajasAngostas ? 'xl:w-[34%]' : 'xl:w-[42%]') : 'xl:w-0',
          )}
        >
          {/* El ancho mínimo evita que los textos se reacomoden mientras se abre. */}
          <div
            hidden={!verDadosDeBaja}
            className={cn('max-xl:pb-6 xl:pl-6', bajasAngostas ? 'xl:min-w-76' : 'xl:min-w-94')}
          >
            {dadosDeBaja}
          </div>
        </section>
      </div>
    </div>
  );
}
