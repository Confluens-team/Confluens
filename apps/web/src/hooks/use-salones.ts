import type {
  ActualizarLandingSalon,
  CrearDistribucion,
  Distribucion,
  ModificarDistribucion,
  ModificarSalon,
  RespuestaExito,
  Salon,
  SalonConDistribuciones,
  SalonPublico,
} from '@confluens/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

// Los 5 salones con distribuciones anidadas llegan en un único request (ver comentario en
// packages/shared/src/esquemas/salon.esquema.ts); no hace falta paginar ni refetch agresivo
// porque el catálogo cambia por seed o alta manual, no en tiempo real.
export function useSalones() {
  return useQuery({
    queryKey: ['salones'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<SalonConDistribuciones[]>>('/salones');
      return respuesta.data;
    },
  });
}

// Catálogo del canal público (HU-07). Query aparte de useSalones —y no el mismo dato filtrado en
// la web— porque son respuestas distintas: esta no trae los salones despublicados ni los precios.
// La clave anidada ['salones', 'publicos'] hace que invalidateQueries({ queryKey: ['salones'] })
// alcance a las dos, que es lo que el criterio 4 pide: si cambian los datos de un salón, la landing
// se actualiza sin un paso de publicación manual.
export function useSalonesPublicos() {
  return useQuery({
    queryKey: ['salones', 'publicos'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<SalonPublico[]>>('/salones/publicos');
      return respuesta.data;
    },
  });
}

// HU-08: publicar/despublicar un salón y asignarle la foto. Invalidar ['salones'] alcanza también
// a ['salones', 'publicos'] por la clave anidada, así que el cambio se ve en la landing sin ningún
// paso de publicación extra (criterio 3). Eso es lo único que hace falta para cumplirlo: la landing
// lee siempre de la base, no hay una copia publicada aparte que sincronizar.
export function useActualizarLandingSalon() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, cambios }: { id: number; cambios: ActualizarLandingSalon }) => {
      const respuesta = await apiFetch<RespuestaExito<Salon>>(`/salones/${id}/landing`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cambios),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['salones'] });
    },
  });
}

// HU-25: alta de una distribución. Las distribuciones llegan anidadas en useSalones, que es lo que
// leen el cotizador, la edición del presupuesto y la agenda; invalidar ['salones'] alcanza para que
// la nueva aparezca en todos esos lugares (criterio 5) y también en la landing.
export function useCrearDistribucion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ salonId, datos }: { salonId: number; datos: CrearDistribucion }) => {
      const respuesta = await apiFetch<RespuestaExito<Distribucion>>(
        `/salones/${salonId}/distribuciones`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['salones'] });
    },
  });
}

// HU-26: modificar los precios del salón. Invalidar ['salones'] actualiza el cotizador y la edición
// del presupuesto, que los leen de useSalones. El precio nuevo avisa a las consultas que quedaron con
// el anterior (Franco, 10/12/2026): se invalidan también las consultas y los eventos.
export function useModificarSalon() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, datos }: { id: number; datos: ModificarSalon }) => {
      const respuesta = await apiFetch<RespuestaExito<SalonConDistribuciones>>(`/salones/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['salones'] });
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

// HU-26: editar una distribución. Como en el alta, invalidar ['salones'] alcanza para que el nombre
// y la capacidad nuevos se vean al presupuestar, al agendar y en los eventos que ya la usan.
export function useModificarDistribucion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      salonId,
      distribucionId,
      datos,
    }: {
      salonId: number;
      distribucionId: number;
      datos: ModificarDistribucion;
    }) => {
      const respuesta = await apiFetch<RespuestaExito<Distribucion>>(
        `/salones/${salonId}/distribuciones/${distribucionId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['salones'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

// HU-25 del Sprint 4: baja lógica (`activo: false`) o reactivación de una distribución. Invalida
// ['salones'] para que deje de ofrecerse (o vuelva) al presupuestar y al agendar.
export function useCambiarEstadoDistribucion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      salonId,
      distribucionId,
      activo,
    }: {
      salonId: number;
      distribucionId: number;
      activo: boolean;
    }) => {
      const respuesta = await apiFetch<RespuestaExito<Distribucion>>(
        `/salones/${salonId}/distribuciones/${distribucionId}/estado`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ activo }),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['salones'] });
    },
  });
}
