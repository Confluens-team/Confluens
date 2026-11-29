import type {
  CrearMedioPago,
  CrearPago,
  CuentaEvento,
  MedioPago,
  ModificarMedioPago,
  RespuestaExito,
  ResultadoAnulacion,
  ResultadoPago,
} from '@confluens/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

// HU-14 C2: historial de pagos del evento más su saldo, recalculado en cada consulta sobre la base
// de cobro de RN-01 (nunca se guarda, sprint-02.md:130).
export function usePagosDeEvento(eventoId: number) {
  return useQuery({
    queryKey: ['eventos', eventoId, 'pagos'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<CuentaEvento>>(`/eventos/${eventoId}/pagos`);
      return respuesta.data;
    },
  });
}

/**
 * HU-14 + HU-13: registra una entrega de plata contra el evento. Puede cambiarle el estado como
 * efecto, no como pedido aparte: al cruzar el 20% de la base de cobro confirma el presupuesto y
 * reserva el salón, y al 100% lo pasa a Cobrado. Por eso invalida `['eventos']` entero (detalle y
 * agenda) y las consultas, no solo la cuenta.
 */
export function useRegistrarPago(eventoId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (datos: CrearPago) => {
      const respuesta = await apiFetch<RespuestaExito<ResultadoPago>>(
        `/eventos/${eventoId}/pagos`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
      // La consulta confirmada sale del listado de Consultas (HU-10): ya vive en la agenda.
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
    },
  });
}

/**
 * HU-35 del Sprint 4: anula un pago sin borrarlo. Como el pago, puede cambiarle el estado al evento
 * (un Cobrado que queda por debajo del total vuelve a Reservado), así que invalida `['eventos']`
 * entero: el detalle, la cuenta y la agenda.
 */
export function useAnularPago(eventoId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (pagoId: number) => {
      const respuesta = await apiFetch<RespuestaExito<ResultadoAnulacion>>(
        `/eventos/${eventoId}/pagos/${pagoId}/anular`,
        { method: 'POST' },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

// Medios activos para poblar el <select> del formulario de cobro, con su habilitación con o sin
// factura (RN-14). Catálogo chico y estable, así que no se refetchea al volver a la vista: solo se
// invalida al dar de alta un medio (useCrearMedioPago).
export function useMediosPago() {
  return useQuery({
    queryKey: ['medios-pago'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<MedioPago[]>>('/medios-pago');
      return respuesta.data;
    },
    staleTime: Infinity,
  });
}

// HU-20: el listado completo del catálogo, con los dados de baja, en orden alfabético. Comparte el
// prefijo de clave con useMediosPago, así el alta de un medio invalida los dos.
export function useListadoMediosPago() {
  return useQuery({
    queryKey: ['medios-pago', 'todos'],
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<MedioPago[]>>(
        '/medios-pago?incluirInactivos=true',
      );
      return respuesta.data;
    },
  });
}

// HU-19: alta de un medio de pago con su habilitación. Al terminar se invalida el catálogo, así el
// formulario de cobro ya lo ofrece en los presupuestos que correspondan.
export function useCrearMedioPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (datos: CrearMedioPago) => {
      const respuesta = await apiFetch<RespuestaExito<MedioPago>>('/medios-pago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['medios-pago'] });
    },
  });
}

// HU-33: modificar el nombre o la habilitación de un medio. Además del catálogo se invalidan las
// cuentas de los eventos (['eventos', id, 'pagos']): los pagos ya registrados muestran el medio con
// su nombre nuevo.
export function useModificarMedioPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, datos }: { id: number; datos: ModificarMedioPago }) => {
      const respuesta = await apiFetch<RespuestaExito<MedioPago>>(`/medios-pago/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['medios-pago'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

// HU-39 del backlog: baja lógica (`activo: false`) o reactivación de un medio de pago. Invalida el
// catálogo, para que deje de ofrecerse (o vuelva) en el formulario de cobro.
export function useCambiarEstadoMedioPago() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, activo }: { id: number; activo: boolean }) => {
      const respuesta = await apiFetch<RespuestaExito<MedioPago>>(`/medios-pago/${id}/estado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activo }),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['medios-pago'] });
    },
  });
}
