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

// RN-13 con un porcentaje por mes (HU-34): el precio se proyecta mes a mes, compuesto, con el
// porcentaje de cada aumento. Se redondea al centavo en cada uno, igual que al subir el tarifario.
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

// Un aumento del tarifario: el día que entra y el porcentaje general de su tramo.
export interface AumentoGeneral {
  fecha: string;
  porcentaje: string;
  // El primer aumento de su mes calendario. Si un tramo empieza a mitad de mes, ese mes puede tener
  // dos; un servicio con porcentaje propio sube solo con el primero, una vez por mes.
  primeroDelMes: boolean;
}

// La misma fecha `meses` después. Si ese mes no tiene el día, el último: 31/01 → 28/02 → 31/03 (se
// cuenta siempre desde el inicio del tramo, así no se corre).
function sumarMeses(fecha: string, meses: number): string {
  const [anio = 0, mes = 0, dia = 0] = fecha.split('-').map(Number);
  const indice = anio * 12 + (mes - 1) + meses;
  const anioNuevo = Math.floor(indice / 12);
  const mesNuevo = (indice % 12) + 1;
  const ultimoDia = new Date(Date.UTC(anioNuevo, mesNuevo, 0)).getUTCDate();
  const dosCifras = (numero: number) => String(numero).padStart(2, '0');
  return `${anioNuevo}-${dosCifras(mesNuevo)}-${dosCifras(Math.min(dia, ultimoDia))}`;
}

// RN-10 / RN-13 con tramos (S-10): los aumentos que entran después de `despuesDe` y hasta `hasta`
// inclusive, en orden. Cada tramo sube los precios el día que empieza y ese mismo día de cada mes,
// mientras dura. La usan la proyección a la fecha del evento y el trabajo que sube el tarifario: así
// los dos cuentan los mismos aumentos.
export function aumentosEntre(
  tramos: readonly TramoDeIncremento[],
  despuesDe: string,
  hasta: string,
): AumentoGeneral[] {
  const fechas = tramos.flatMap((tramo) => {
    const fin = tramo.hasta !== null && tramo.hasta < hasta ? tramo.hasta : hasta;
    const delTramo: { fecha: string; porcentaje: string }[] = [];
    for (let i = 0, fecha = tramo.desde; fecha <= fin; fecha = sumarMeses(tramo.desde, ++i)) {
      delTramo.push({ fecha, porcentaje: tramo.porcentaje });
    }
    return delTramo;
  });
  fechas.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return fechas
    .map((aumento, i) => ({
      ...aumento,
      primeroDelMes: fechas[i - 1]?.fecha.slice(0, 7) !== aumento.fecha.slice(0, 7),
    }))
    .filter(({ fecha }) => fecha > despuesDe);
}

// Los porcentajes con que se proyecta el salón, o un servicio sin porcentaje propio.
export const porcentajesGenerales = (aumentos: readonly AumentoGeneral[]): string[] =>
  aumentos.map(({ porcentaje }) => porcentaje);

// Los porcentajes con que se proyecta un servicio: los generales, o el propio una vez por mes si
// tiene (HU-34: el propio reemplaza al general, no se suman).
export function porcentajesDelServicio(
  aumentos: readonly AumentoGeneral[],
  porcentajePropio: string | null | undefined,
): string[] {
  return porcentajePropio === null || porcentajePropio === undefined
    ? porcentajesGenerales(aumentos)
    : aumentos.filter(({ primeroDelMes }) => primeroDelMes).map(() => porcentajePropio);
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
