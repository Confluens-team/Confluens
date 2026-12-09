import type { EventoAgenda } from '@confluens/shared';

/**
 * El orden de la pestaña Eventos (pruebas manuales, 08/12/2026): primero lo que viene, del próximo
 * evento al más lejano; después los que ya pasaron, del más reciente al más viejo. Un evento de
 * varios días que está en curso (empezó y todavía no terminó) cuenta como próximo.
 *
 * `hoy` es «AAAA-MM-DD»; las fechas del evento también, así que se comparan como texto.
 */
export function ordenarParaLaLista<E extends Pick<EventoAgenda, 'fecha' | 'fechaFin' | 'inicio'>>(
  eventos: readonly E[],
  hoy: string,
): { proximos: E[]; pasados: E[] } {
  const dia = (fecha: string) => fecha.slice(0, 10);
  const clave = (evento: E) => `${dia(evento.fecha)} ${evento.inicio ?? ''}`;
  const proximos = eventos
    .filter((evento) => dia(evento.fechaFin) >= hoy)
    .sort((a, b) => clave(a).localeCompare(clave(b)));
  const pasados = eventos
    .filter((evento) => dia(evento.fechaFin) < hoy)
    .sort((a, b) => clave(b).localeCompare(clave(a)));
  return { proximos, pasados };
}
