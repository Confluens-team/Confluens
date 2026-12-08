import type { FormatoArmado, RespuestaExito } from '@confluens/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

// Formatos de armado de la landing. El mismo listado público lo usan la landing y Landing y fotos.
export function useFormatosArmado() {
  return useQuery({
    queryKey: ['formatos-armado'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<FormatoArmado[]>>('/formatos-armado');
      return respuesta.data;
    },
  });
}

// fotoUrl null quita la foto.
export function useActualizarFotoFormato() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, fotoUrl }: { id: number; fotoUrl: string | null }) => {
      const respuesta = await apiFetch<RespuestaExito<FormatoArmado>>(
        `/formatos-armado/${id}/foto`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fotoUrl }),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['formatos-armado'] });
    },
  });
}
