import type {
  ActualizarConfiguracionPrecios,
  ConfiguracionPrecios,
  RespuestaExito,
} from '@confluens/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

// RN-13 con tramos (HU-34): los tramos del incremento mensual con los que el cotizador y el editor del presupuesto
// proyectan los precios a la fecha del evento, igual que la API.
export function useConfiguracionPrecios() {
  return useQuery({
    queryKey: ['configuracion-precios'],
    queryFn: async () => {
      const respuesta =
        await apiFetch<RespuestaExito<ConfiguracionPrecios>>('/configuracion-precios');
      return respuesta.data;
    },
  });
}

export function useGuardarConfiguracionPrecios() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (datos: ActualizarConfiguracionPrecios) => {
      const respuesta = await apiFetch<RespuestaExito<ConfiguracionPrecios>>(
        '/configuracion-precios',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['configuracion-precios'] });
      // El porcentaje nuevo avisa a las consultas que quedaron con los precios anteriores (Franco,
      // 10/12/2026): el listado y el detalle lo muestran.
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
      // HU-34: los servicios que pasaron al porcentaje general. Y si un tramo empieza hoy, subieron
      // los precios de lista de los servicios y de los salones.
      void queryClient.invalidateQueries({ queryKey: ['servicios'] });
      void queryClient.invalidateQueries({ queryKey: ['salones'] });
    },
  });
}
