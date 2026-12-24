import {
  aumentosEntre,
  hoyEnZonaEventos,
  porcentajesDelServicio,
  porcentajesGenerales,
  proyectarPrecioPorMeses,
  type TramoDeIncremento,
} from '@confluens/shared';

// RN-13 con tramos (HU-34): la misma cuenta que hace la API al armar o recalcular un presupuesto,
// para mostrar los precios antes de guardar. Entran los aumentos que hay entre hoy y la fecha de
// referencia; un servicio con porcentaje propio usa el suyo, una vez por mes. Los
// tercerizados no se proyectan (RN-10).
export function proyectorDePrecios(
  tramos: readonly TramoDeIncremento[],
  hoy: string = hoyEnZonaEventos(),
) {
  const aumentosHasta = (fecha: string) => aumentosEntre(tramos, hoy, fecha);
  return {
    // Si algún aumento cambia los precios hasta esa fecha (para decir «precios proyectados»).
    proyecta: (fecha: string) =>
      aumentosHasta(fecha).some(({ porcentaje }) => Number(porcentaje) > 0),
    // El salón, o cualquier precio que va con el porcentaje general.
    general: (precio: string, fecha: string) =>
      proyectarPrecioPorMeses(precio, porcentajesGenerales(aumentosHasta(fecha))),
    // Un servicio del catálogo, con su porcentaje propio si tiene.
    servicio: (
      servicio: { tercerizado: boolean; porcentajeIncremento: string | null },
      precio: string,
      fecha: string,
    ) =>
      servicio.tercerizado
        ? precio
        : proyectarPrecioPorMeses(
            precio,
            porcentajesDelServicio(aumentosHasta(fecha), servicio.porcentajeIncremento),
          ),
  };
}

// El texto del incremento que rige ahora, para las leyendas («+3% por mes» o «por tramos»).
export function textoDelIncremento(tramos: readonly TramoDeIncremento[]): string {
  const distintos = new Set(tramos.map((t) => Number(t.porcentaje)));
  if (distintos.size === 1) return `+${[...distintos][0]}% por mes`;
  return 'con el incremento mensual de cada tramo';
}
