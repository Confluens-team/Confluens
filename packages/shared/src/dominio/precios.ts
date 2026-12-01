import { ZONA_HORARIA_EVENTOS } from '../esquemas/comunes.esquema.js';

// Precios de RN-11 (recargo por modalidad) y RN-13 (proyección a la fecha del evento). A diferencia
// de la seña (importes.ts), acá sí se comparte la aritmética: el cotizador y el editor del
// presupuesto muestran el precio antes de guardarlo, y la API tiene que llegar exactamente al mismo
// número (modelo-datos.md, «Precios congelados y proyectados»). Para que sea exacto en `number`, la
// cuenta se hace en centavos enteros y se redondea en cada paso; entra y sale como string con dos
// decimales, igual que esquemaImporte.

export const MODALIDADES_SERVICIO = ['Normal', 'Continuo', 'EnMesa'] as const;
export type ModalidadServicio = (typeof MODALIDADES_SERVICIO)[number];

// RN-11: porcentaje entero sobre el precio base por persona, sin IVA.
export const RECARGO_MODALIDAD: Record<ModalidadServicio, number> = {
  Normal: 0,
  Continuo: 20,
  EnMesa: 30,
};

export const NOMBRE_MODALIDAD: Record<ModalidadServicio, string> = {
  Normal: 'Normal',
  Continuo: 'Continuo en salón',
  EnMesa: 'En mesas con mozo',
};

const aCentavos = (importe: number | string) => Math.round(Number(importe) * 100);
const deCentavos = (centavos: number) => (centavos / 100).toFixed(2);

// RN-11: el precio unitario de la línea es el base con el recargo de la modalidad.
export function aplicarModalidad(
  precioBase: number | string,
  modalidad: ModalidadServicio,
): string {
  return deCentavos(
    Math.round((aCentavos(precioBase) * (100 + RECARGO_MODALIDAD[modalidad])) / 100),
  );
}

// Meses calendario entre el mes de `hoy` y el del evento, los dos como YYYY-MM-DD. El incremento se
// aplica el primer día de cada mes (S-10), así que un evento en el mes en curso, o en uno pasado,
// no se proyecta.
export function mesesHastaEvento(hoy: string, fechaEvento: string): number {
  const [anioHoy = 0, mesHoy = 0] = hoy.split('-').map(Number);
  const [anioEvento = 0, mesEvento = 0] = fechaEvento.split('-').map(Number);
  return Math.max(0, (anioEvento - anioHoy) * 12 + (mesEvento - mesHoy));
}

// RN-13 con un porcentaje por mes (HU-34): el precio se proyecta mes a mes, compuesto, con el
// porcentaje de cada mes. Se redondea al centavo una vez por mes, como si el aumento se hubiera
// aplicado al tarifario cada día 1.
export function proyectarPrecioPorMeses(
  precio: number | string,
  porcentajes: readonly (number | string)[],
): string {
  let centavos = aCentavos(precio);
  for (const porcentaje of porcentajes) {
    const puntosBasicos = Math.round(Number(porcentaje) * 100);
    centavos = Math.round((centavos * (10000 + puntosBasicos)) / 10000);
  }
  return deCentavos(centavos);
}

// RN-13: precio_actual × (1 + p)^meses, compuesto, con el mismo porcentaje todos los meses (el
// porcentaje propio de un servicio, HU-34).
export function proyectarPrecio(
  precio: number | string,
  porcentajeMensual: number | string,
  meses: number,
): string {
  return proyectarPrecioPorMeses(precio, Array<number | string>(meses).fill(porcentajeMensual));
}

// HU-34 / RN-10: un tramo del porcentaje general de incremento. `hasta` null en el último: no
// termina. Las fechas como YYYY-MM-DD; el porcentaje como string con hasta dos decimales.
export interface TramoDeIncremento {
  desde: string;
  hasta: string | null;
  porcentaje: string;
}

// El porcentaje general vigente un día: el del tramo que lo contiene, o 0 si ninguno (un día
// anterior al primer tramo).
export function porcentajeDelDia(tramos: readonly TramoDeIncremento[], fecha: string): string {
  const tramo = tramos.find((t) => t.desde <= fecha && (t.hasta === null || fecha <= t.hasta));
  return tramo?.porcentaje ?? '0';
}

// RN-13 con tramos (HU-34): el porcentaje de cada mes que hay entre el mes de `hoy` y el del evento.
// El aumento se aplica el día 1 de cada mes (S-10) con el tramo vigente ese día: un evento en el
// mes en curso, o en uno pasado, no se proyecta (lista vacía).
export function porcentajesHastaEvento(
  tramos: readonly TramoDeIncremento[],
  hoy: string,
  fechaEvento: string,
): string[] {
  const [anio = 0, mes = 0] = hoy.split('-').map(Number);
  return Array.from({ length: mesesHastaEvento(hoy, fechaEvento) }, (_, i) => {
    const indice = anio * 12 + (mes - 1) + i + 1;
    const primerDia = `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}-01`;
    return porcentajeDelDia(tramos, primerDia);
  });
}

// Los porcentajes con que se proyecta un servicio: los generales, o su porcentaje propio en cada
// uno de esos meses si tiene (HU-34: el propio reemplaza al general, no se suman).
export function porcentajesDelServicio(
  generales: readonly string[],
  porcentajePropio: string | null | undefined,
): string[] {
  return porcentajePropio === null || porcentajePropio === undefined
    ? [...generales]
    : generales.map(() => porcentajePropio);
}

const FORMATO_FECHA_EVENTO = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA_EVENTOS,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// La fecha de hoy (YYYY-MM-DD) en la zona de los eventos (ADR 0010), no la del proceso ni la del
// navegador: en Render el contenedor corre en UTC y a las 22 h de Córdoba ya sería mañana.
export function hoyEnZonaEventos(ahora: Date = new Date()): string {
  return FORMATO_FECHA_EVENTO.format(ahora);
}
