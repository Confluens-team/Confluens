import type {
  CrearServicio,
  ModificarServicio,
  RespuestaExito,
  Servicio,
  ServicioPublico,
} from '@confluens/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

// Catálogo de servicios: mismo criterio que useSalones (HU-01), sin refetch agresivo porque el
// catálogo cambia por alta manual, no en tiempo real. Sin parámetro trae solo los activos, que es lo
// que se ofrece al presupuestar; Servicios y precios pide también los dados de baja (HU-35 del
// backlog). La clave cuelga de ['servicios'] para que las mutaciones invaliden las dos.
export function useServicios(incluirInactivos = false) {
  return useQuery({
    queryKey: incluirInactivos ? ['servicios', 'con-inactivos'] : ['servicios'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<Servicio[]>>(
        incluirInactivos ? '/servicios?incluirInactivos=true' : '/servicios',
      );
      return respuesta.data;
    },
  });
}

// Oferta gastronómica del canal público (HU-07), sin precios. Misma razón de ser y misma
// convención de clave anidada que useSalonesPublicos.
export function useServiciosPublicos() {
  return useQuery({
    queryKey: ['servicios', 'publicos'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<ServicioPublico[]>>('/servicios/publicos');
      return respuesta.data;
    },
  });
}

export function useCrearServicio() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (datos: CrearServicio) => {
      const respuesta = await apiFetch<RespuestaExito<Servicio>>('/servicios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return respuesta.data;
    },
    // Invalida el catálogo para que el listado refleje el alta sin recargar la página (criterio 1:
    // "queda disponible para seleccionar").
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['servicios'] });
    },
  });
}

// HU-32 del Sprint 4: modificar un servicio. Invalida el catálogo (y por la clave anidada, la
// landing). Un cambio de precio, de porcentaje propio o de tercerizado avisa a las consultas que
// quedaron con el precio anterior (Franco, 10/12/2026): se invalidan también las consultas y los eventos.
export function useModificarServicio() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, datos }: { id: number; datos: ModificarServicio }) => {
      const respuesta = await apiFetch<RespuestaExito<Servicio>>(`/servicios/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['servicios'] });
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

// HU-08: foto del servicio en la landing. Mismo criterio de invalidación que
// useActualizarLandingSalon. fotoUrl null quita la foto.
export function useActualizarLandingServicio() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, fotoUrl }: { id: number; fotoUrl: string | null }) => {
      const respuesta = await apiFetch<RespuestaExito<Servicio>>(`/servicios/${id}/landing`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fotoUrl }),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['servicios'] });
    },
  });
}

// HU-35 del backlog: baja lógica (`activo: false`) o reactivación de un servicio. Invalida
// ['servicios'] para que deje de ofrecerse (o vuelva) en el cotizador, el panel y la landing.
export function useCambiarEstadoServicio() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, activo }: { id: number; activo: boolean }) => {
      const respuesta = await apiFetch<RespuestaExito<Servicio>>(`/servicios/${id}/estado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activo }),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['servicios'] });
    },
  });
}
