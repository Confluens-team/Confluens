import type { FiltrosReporteIngresos, ReporteIngresos, RespuestaExito } from '@confluens/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

const queryDelPeriodo = ({ desde, hasta }: FiltrosReporteIngresos) =>
  new URLSearchParams({ desde, hasta }).toString();

// HU-21 del backlog: el reporte de ingresos de un período. El anterior queda a la vista mientras
// carga el nuevo, para que la pantalla no salte al cambiar las fechas.
export function useReporteIngresos(filtros: FiltrosReporteIngresos, habilitado: boolean) {
  return useQuery({
    queryKey: ['reportes', 'ingresos', filtros],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<ReporteIngresos>>(
        `/reportes/ingresos?${queryDelPeriodo(filtros)}`,
      );
      return respuesta.data;
    },
    enabled: habilitado,
    placeholderData: keepPreviousData,
  });
}

// La dirección del Excel del período (la descarga la hace el navegador, como en la auditoría).
export function urlDeExportacionIngresos(filtros: FiltrosReporteIngresos): string {
  return `${import.meta.env.VITE_API_URL ?? ''}/api/reportes/ingresos/exportar?${queryDelPeriodo(filtros)}`;
}
