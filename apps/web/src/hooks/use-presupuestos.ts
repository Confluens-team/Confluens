import type {
  ChoquesDeConsulta,
  ConsultaDetallada,
  CrearConsultaManual,
  CrearConsultaSocial,
  CrearPresupuesto,
  CrearSolicitud,
  DecisionDePrecios,
  FiltrosPresupuestos,
  ModificarPresupuesto,
  PresupuestoDetallado,
  PresupuestoListado,
  RespuestaExito,
  SeguimientoConsulta,
  Solicitud,
} from '@confluens/shared';
import { diasDeCotizacion } from '@confluens/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { apiFetch } from '@/lib/api';

// Cotizador del cliente registrado (landing). Registra primero la Solicitud —así la consulta le
// aparece al Responsable de Eventos en su listado, igual que las del formulario público— y después
// genera el Presupuesto Estimado vinculado a ella (HU-15).
export function useSolicitarPresupuesto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (datos: Omit<CrearPresupuesto, 'solicitudId'>) => {
      // HU-50: la solicitud describe el evento por su primer día, con la mayor cantidad de personas.
      const dias = diasDeCotizacion(datos);
      const solicitud: CrearSolicitud = {
        nombre: datos.nombre,
        telefono: datos.telefono,
        correo: datos.correo,
        fechaDeseada: dias[0]!.fecha,
        cantidadPersonas: Math.max(...dias.map((dia) => dia.cantidadPersonas)),
        salonId: dias[0]!.salonIds[0] ?? null,
      };
      const creada = await apiFetch<RespuestaExito<Solicitud>>('/solicitudes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(solicitud),
      });
      const respuesta = await apiFetch<RespuestaExito<PresupuestoDetallado>>('/presupuestos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...datos, solicitudId: creada.data.id }),
      });
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['solicitudes'] });
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
    },
  });
}

// El personal carga a mano una consulta, con el cliente elegido en el buscador o uno nuevo que la
// API da de alta en la misma operación. Sin Solicitud: no la pidió el cliente desde la landing.
export function useCrearConsultaManual() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (datos: CrearConsultaManual) => {
      const respuesta = await apiFetch<RespuestaExito<PresupuestoDetallado>>(
        '/presupuestos/manual',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
      void queryClient.invalidateQueries({ queryKey: ['clientes'] });
    },
  });
}

// ADR 0008: la consulta de un evento social. Igual que el cotizador, registra primero la Solicitud
// (sin salón) y después la consulta vinculada a ella. No hay presupuesto: lo arma el Responsable de
// Eventos. El cliente lo toma la API de la sesión; los datos de contacto van solo en la Solicitud.
export function useEnviarConsultaSocial() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      contacto,
      consulta,
    }: {
      contacto: { nombre: string; telefono: string; correo: string };
      consulta: Omit<CrearConsultaSocial, 'solicitudId'>;
    }) => {
      const solicitud: CrearSolicitud = {
        ...contacto,
        fechaDeseada: consulta.fecha,
        cantidadPersonas: consulta.cantidadPersonas,
        salonId: null,
      };
      const creada = await apiFetch<RespuestaExito<Solicitud>>('/solicitudes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(solicitud),
      });
      const respuesta = await apiFetch<RespuestaExito<PresupuestoDetallado>>(
        '/presupuestos/social',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...consulta, solicitudId: creada.data.id }),
        },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['solicitudes'] });
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
    },
  });
}

// HU-10: listado del personal. Solo viajan los filtros con valor; mientras llega la respuesta de
// un filtro nuevo se sigue mostrando la anterior, para que la tabla no parpadee al escribir.
export function usePresupuestos(filtros: FiltrosPresupuestos) {
  return useQuery({
    queryKey: ['presupuestos', filtros],
    queryFn: async () => {
      const parametros = new URLSearchParams(
        Object.entries(filtros).filter((par): par is [string, string] => !!par[1]),
      );
      const consulta = parametros.size > 0 ? `?${parametros}` : '';
      const respuesta = await apiFetch<RespuestaExito<PresupuestoListado[]>>(
        `/presupuestos${consulta}`,
      );
      return respuesta.data;
    },
    placeholderData: keepPreviousData,
  });
}

// HU-12: una consulta con todo lo necesario para mostrarla y editarla.
// Sin id (un evento sin presupuesto) no se pide nada.
export function useConsulta(id: number | undefined) {
  return useQuery({
    queryKey: ['presupuestos', 'consulta', id],
    enabled: id !== undefined,
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<ConsultaDetallada>>(`/presupuestos/${id}`);
      return respuesta.data;
    },
  });
}

// HU-50: el aviso preventivo de solapamientos de una consulta (día, salón, evento y horario).
// Sin id (un evento sin presupuesto, o uno que ya no está en consulta) no se pide nada.
// A5 del Sprint 6: con `enPantalla` (los días y los salones que se están editando) la API calcula
// los choques con eso y no con lo guardado, así un salón recién agregado avisa antes de guardar.
// Mientras llega la respuesta nueva se sigue mostrando la anterior, para que el aviso no parpadee.
export function useChoquesDeConsulta(
  id: number | undefined,
  enPantalla?: { fecha: string; salonIds: number[] }[],
) {
  const parametros = new URLSearchParams();
  for (const dia of enPantalla ?? [])
    parametros.append('dia', `${dia.fecha}:${dia.salonIds.join(',')}`);
  const consulta = parametros.size ? `?${parametros}` : '';
  return useQuery({
    queryKey: ['presupuestos', 'consulta', id, 'choques', consulta],
    enabled: id !== undefined,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<ChoquesDeConsulta>>(
        `/presupuestos/${id}/choques${consulta}`,
      );
      return respuesta.data;
    },
  });
}

// Modificar (también recalcular) o dar de baja cambian el listado, la consulta y el evento (su detalle y la
// agenda): se invalida todo eso.
function useAccionSobreConsulta<T>(accion: (datos: T) => Promise<ConsultaDetallada>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: accion,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}

export function useModificarConsulta(id: number) {
  return useAccionSobreConsulta(async (datos: ModificarPresupuesto) => {
    const respuesta = await apiFetch<RespuestaExito<ConsultaDetallada>>(`/presupuestos/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    });
    return respuesta.data;
  });
}

export function useDarDeBajaConsulta(id: number) {
  return useAccionSobreConsulta(async () => {
    const respuesta = await apiFetch<RespuestaExito<ConsultaDetallada>>(
      `/presupuestos/${id}/dar-de-baja`,
      { method: 'POST' },
    );
    return respuesta.data;
  });
}

// Franco, 10/12/2026: qué hace el Responsable de Eventos con un presupuesto que quedó con los precios
// anteriores: recalcularlo con los de hoy o mantenerlos.
export function useDecidirPrecios(id: number) {
  return useAccionSobreConsulta(async (decision: DecisionDePrecios) => {
    const respuesta = await apiFetch<RespuestaExito<ConsultaDetallada>>(
      `/presupuestos/${id}/precios`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(decision),
      },
    );
    return respuesta.data;
  });
}

// Tilda o destilda el aviso de recepción y el envío formal. La consulta se actualiza con la
// respuesta y el listado se vuelve a pedir: el cartel «Nuevo» depende del aviso.
export function useSeguimientoConsulta(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (cambios: SeguimientoConsulta) => {
      const respuesta = await apiFetch<RespuestaExito<ConsultaDetallada>>(
        `/presupuestos/${id}/seguimiento`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cambios),
        },
      );
      return respuesta.data;
    },
    onSuccess: (consulta) => {
      queryClient.setQueryData(['presupuestos', 'consulta', id], consulta);
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
    },
  });
}

// El tacho del listado: saca de Consultas un presupuesto Cancelado sin borrarlo (sigue en su
// detalle, en el evento y en la cuenta). Solo cambia el listado, así que es lo único que se invalida.
export function useOcultarConsulta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      apiFetch<undefined>(`/presupuestos/${id}/ocultar`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
    },
  });
}

// Arma el presupuesto vacío de un evento que no tiene ninguno (el equivalente a lo que la consulta
// social crea junto con el evento). Deja la consulta lista para cargarle salón y servicios, así que
// invalida el listado y el evento, que pasa a tener base de cobro.
export function useArmarPresupuestoDeEvento(eventoId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const respuesta = await apiFetch<RespuestaExito<PresupuestoDetallado>>(
        `/presupuestos/para-evento/${eventoId}`,
        { method: 'POST' },
      );
      return respuesta.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['presupuestos'] });
      void queryClient.invalidateQueries({ queryKey: ['eventos'] });
    },
  });
}
