import {
  etiquetaTipoEvento,
  type PresupuestoListado,
  type RespuestaExito,
} from '@confluens/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { apiFetch } from '@/lib/api';
import { formatearFechaNumerica, nombreCompleto } from '@/lib/formato';
import { consultasParaAvisar, esConsultaNueva } from '@/paginas/panel/consultas-nuevas';

// Avisos de consultas nuevas (13/12/2026). Mientras el panel está abierto, aunque esté minimizado o
// en otra pestaña, pregunta cada 30 segundos si llegaron consultas. Si hay una nueva, muestra una
// notificación del sistema y un número sobre el ícono de la app instalada. Con el panel cerrado no
// avisa: para eso hace falta push desde la API, que queda para más adelante.

const CADA_CUANTO_MS = 30_000;
// Con más que esto juntas, un solo aviso con la cantidad en vez de uno por consulta.
const AVISOS_SUELTOS = 3;

export const soportaAvisos = () => typeof window !== 'undefined' && 'Notification' in window;

function claveDelUsuario(usuarioId: number) {
  return `confluens:consultas-avisadas:${usuarioId}`;
}

function leerAvisadas(usuarioId: number): number[] | null {
  try {
    const guardado = localStorage.getItem(claveDelUsuario(usuarioId));
    const valor: unknown = guardado ? JSON.parse(guardado) : null;
    return Array.isArray(valor) ? valor.filter((id): id is number => Number.isInteger(id)) : null;
  } catch {
    return null;
  }
}

// El número sobre el ícono de la app instalada (Chrome y Edge en la compu; Safari en iPhone).
export function ponerInsignia(cantidad: number) {
  const nav = navigator as Navigator & {
    setAppBadge?: (cantidad?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  const pedido = cantidad > 0 ? nav.setAppBadge?.(cantidad) : nav.clearAppBadge?.();
  pedido?.catch(() => undefined);
}

export async function notificar(titulo: string, cuerpo: string, etiqueta: string) {
  const opciones: NotificationOptions = {
    body: cuerpo,
    tag: etiqueta,
    icon: '/app/icono-192.png',
    data: { url: '/admin/consultas' },
  };
  // Por el service worker, que es lo que funciona en la app instalada y en Android; si no hay uno
  // registrado, el aviso común del navegador.
  const registro = await navigator.serviceWorker?.getRegistration();
  if (registro) await registro.showNotification(titulo, opciones);
  else new Notification(titulo, opciones);
}

async function avisar(consultas: PresupuestoListado[]) {
  if (!soportaAvisos() || Notification.permission !== 'granted') return;
  if (consultas.length > AVISOS_SUELTOS) {
    await notificar(
      `${consultas.length} consultas nuevas`,
      'Entrá a Consultas para verlas.',
      'consultas-nuevas',
    );
    return;
  }
  for (const consulta of consultas) {
    await notificar(
      `Nueva consulta de ${nombreCompleto(consulta.cliente)}`,
      `${etiquetaTipoEvento(consulta)} · ${formatearFechaNumerica(consulta.fechaEvento)}`,
      `consulta-${consulta.id}`,
    );
  }
}

/** Cuántas consultas nuevas hay. Avisa de las que llegan mientras el panel está abierto. */
export function useConsultasNuevas(usuarioId: number): number {
  const queryClient = useQueryClient();
  const listado = useQuery({
    queryKey: ['presupuestos', 'avisos'],
    queryFn: async () =>
      (await apiFetch<RespuestaExito<PresupuestoListado[]>>('/presupuestos')).data,
    refetchInterval: CADA_CUANTO_MS,
    refetchIntervalInBackground: true,
  });
  const nuevas = (listado.data ?? []).filter(esConsultaNueva).length;

  useEffect(() => {
    if (!listado.data) return;
    const { aAvisar, avisadas } = consultasParaAvisar(listado.data, leerAvisadas(usuarioId));
    try {
      localStorage.setItem(claveDelUsuario(usuarioId), JSON.stringify(avisadas));
    } catch {
      // Sin almacenamiento (modo privado estricto) se sigue igual: a lo sumo avisa de nuevo.
    }
    ponerInsignia(avisadas.length);
    if (aAvisar.length === 0) return;
    // Que el listado de Consultas, si está abierto, también muestre la nueva sin recargar.
    void queryClient.invalidateQueries({
      predicate: (consulta) =>
        consulta.queryKey[0] === 'presupuestos' && consulta.queryKey[1] !== 'avisos',
    });
    avisar(aAvisar).catch((error: unknown) => {
      console.warn('No se pudo mostrar el aviso de consulta nueva:', error);
    });
  }, [listado.data, queryClient, usuarioId]);

  return nuevas;
}
