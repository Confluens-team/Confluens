import type { RespuestaExito } from '@confluens/shared';
import { useQuery } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

const SIN_FERIADOS: ReadonlySet<string> = new Set();

// Feriados nacionales y días puente (fechas AAAA-MM-DD) para el plazo de cancelación de RN-07. La
// API los lee de ArgentinaDatos y los guarda un día; acá también se guardan medio día. Mientras
// cargan, o si no se pueden leer, el plazo se cuenta solo de lunes a viernes.
export function useFeriados(): ReadonlySet<string> {
  const { data } = useQuery({
    queryKey: ['feriados'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<string[]>>('/feriados');
      return new Set(respuesta.data) as ReadonlySet<string>;
    },
    staleTime: 12 * 60 * 60 * 1000,
  });
  return data ?? SIN_FERIADOS;
}
