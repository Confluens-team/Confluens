import type {
  AltaClientePorPersonal,
  AsignarEtiqueta,
  ClienteConResumen,
  FiltrosClientes,
  FiltrosHistorialCliente,
  HistorialCliente,
  ModificarCliente,
  RespuestaExito,
} from '@confluens/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

/**
 * HU-16: listado de clientes del panel, con su cantidad de eventos y solicitudes. La búsqueda la
 * resuelve la API; mientras llega la respuesta de una búsqueda nueva se sigue mostrando la anterior
 * para que la tabla no parpadee con cada tecla.
 */
export function useClientes(filtros: FiltrosClientes = {}) {
  return useQuery({
    queryKey: ['clientes', filtros],
    queryFn: async () => {
      const parametros = new URLSearchParams();
      if (filtros.busqueda) parametros.set('busqueda', filtros.busqueda);
      const consulta = parametros.size ? `?${parametros}` : '';
      const respuesta = await apiFetch<RespuestaExito<ClienteConResumen[]>>(`/clientes${consulta}`);
      return respuesta.data;
    },
    placeholderData: keepPreviousData,
  });
}

// HU-16 C4: la ficha de un cliente.
export function useCliente(id: number) {
  return useQuery({
    queryKey: ['clientes', id],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<ClienteConResumen>>(`/clientes/${id}`);
      return respuesta.data;
    },
  });
}

/**
 * HU-18: el historial de eventos de un cliente y su resumen por estado. La clave empieza con
 * 'eventos' para que se refresque sola cuando un pago, una cancelación o una modificación
 * invalidan los eventos (use-eventos.ts, use-pagos.ts).
 */
export function useHistorialCliente(clienteId: number, filtros: FiltrosHistorialCliente = {}) {
  return useQuery({
    queryKey: ['eventos', 'cliente', clienteId, filtros],
    queryFn: async () => {
      const parametros = new URLSearchParams();
      if (filtros.estado?.length) parametros.set('estado', filtros.estado.join(','));
      if (filtros.desde) parametros.set('desde', filtros.desde);
      if (filtros.hasta) parametros.set('hasta', filtros.hasta);
      const consulta = parametros.size ? `?${parametros}` : '';
      const respuesta = await apiFetch<RespuestaExito<HistorialCliente>>(
        `/clientes/${clienteId}/eventos${consulta}`,
      );
      return respuesta.data;
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * Le pone o le quita (etiquetaId null) la etiqueta a un cliente. La etiqueta se muestra también en
 * Consultas y en la agenda, así que se invalidan esas listas además de la de clientes.
 */
export function useAsignarEtiqueta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ clienteId, ...datos }: AsignarEtiqueta & { clienteId: number }) => {
      const respuesta = await apiFetch<RespuestaExito<ClienteConResumen>>(
        `/clientes/${clienteId}/etiqueta`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

/**
 * Alta de un cliente desde Clientes (sin cuenta). Se ve en el listado y entre los resultados del
 * buscador de la consulta manual, que cuelgan de ['clientes'].
 */
export function useCrearCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (datos: AltaClientePorPersonal) => {
      const respuesta = await apiFetch<RespuestaExito<ClienteConResumen>>('/clientes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

/**
 * HU-17: corrige los datos de contacto de un cliente. El nombre y el teléfono se ven en el listado,
 * en la agenda, en las consultas y en el historial, así que se invalidan todas esas listas.
 */
export function useModificarCliente() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ clienteId, ...datos }: ModificarCliente & { clienteId: number }) => {
      const respuesta = await apiFetch<RespuestaExito<ClienteConResumen>>(
        `/clientes/${clienteId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

/**
 * TEMPORAL, para practicar la presentación de la tesis (Franco, 14/12/2026): se quita después.
 * Elimina la cuenta de práctica con todo lo suyo. Sus consultas y eventos desaparecen de todas las
 * listas, así que se invalidan las mismas que al modificar un cliente.
 */
export function useEliminarCuentaDePractica() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (clienteId: number) =>
      apiFetch<void>(`/clientes/${clienteId}/cuenta-practica`, { method: 'DELETE' }),
    onSuccess: (_respuesta, clienteId) => {
      queryClient.removeQueries({ queryKey: ['clientes', clienteId] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}
