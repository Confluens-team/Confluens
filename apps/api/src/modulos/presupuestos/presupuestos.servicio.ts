import { createHash } from 'node:crypto';

import {
  aModificacionDeUnDia,
  aplicarModalidad,
  CODIGOS_ERROR,
  DIAS_VIGENCIA_PRESUPUESTO,
  fechasDeLaFranja,
  sumarDias,
  diasDeCotizacion,
  diasDeModificacion,
  horaDelEvento,
  hoyEnZonaEventos,
  porcentajesDelServicio,
  porcentajesGenerales,
  minutosDeHora,
  proyectarPrecioPorMeses,
  type TramoDeIncremento,
  type AumentoGeneral,
  aumentosEntre,
  type ChoquesDeConsulta,
  type ClienteDeConsulta,
  type ConsultaDetallada,
  type LineaCambiada,
  type CrearConsultaManual,
  type CrearConsultaSocial,
  type CrearPresupuesto,
  type DecisionDePrecios,
  type DiaCotizado,
  type DiaModificado,
  type EventoReutilizado,
  type FiltrosPresupuestos,
  type ModalidadServicio,
  type ModificarPresupuesto,
  type PresupuestoListado,
  type ReutilizarEvento,
  type SalonModificado,
  type SeguimientoConsulta,
  type TipoJornada,
} from '@confluens/shared';

import { Prisma } from '../../generated/prisma/client.js';
import { armadoDe } from '../../lib/armado.js';
import { avisoDeChoques, textoDelDia } from '../../lib/aviso-de-choques.js';
import {
  alcanza,
  calcularBaseDeCobro,
  calcularExcedente,
  PORCENTAJE_TOTAL,
} from '../../lib/base-de-cobro.js';
import { correspondenciaDeDias } from '../../lib/correspondencia-de-dias.js';
import { type Correo, enviarCorreo } from '../../lib/correo.js';
import { ErrorApi } from '../../lib/errores.js';
import { esDeVariosDias } from '../../lib/evento-de-varios-dias.js';
import { esViolacionDeSolapamiento } from '../../lib/prisma-errores.js';
import { avisarConsultaRecibida } from './presupuestos.correo.js';
import * as presupuestosRepositorioReal from './presupuestos.repositorio.js';
import type {
  LineaEnviada,
  LineaNueva,
  PresupuestosRepositorio,
} from './presupuestos.repositorio.js';

// RN-08: el presupuesto tiene una vigencia de 10 días desde su emisión. Vencido, lo pasa a
// Expirado el trabajo de trabajos/vigencia.trabajo.ts.
export function calcularVencimiento(fechaEmision: Date): Date {
  const venceEn = new Date(fechaEmision);
  venceEn.setUTCDate(venceEn.getUTCDate() + DIAS_VIGENCIA_PRESUPUESTO);
  return venceEn;
}

// Total sin IVA (RN-05): la suma de todas las líneas, tercerizados incluidos (dominio.md).
function sumarLineas(lineas: LineaCalculada[]): Prisma.Decimal {
  return lineas.reduce((acumulado, linea) => acumulado.plus(linea.subtotal), new Prisma.Decimal(0));
}

type LineaCalculada = LineaNueva;

// Sin precio (null) la línea queda "a cotizar" (HU-11): va en 0, así no suma al total, hasta que el
// personal complete el precio. `horaEstimada` ("HH:mm") es a qué hora del evento se espera el
// servicio; la línea del salón no la lleva, por eso el default es null.
function calcularLinea(
  servicioId: number | null,
  descripcion: string,
  cantidad: number,
  precioUnitario: Prisma.Decimal | string | null,
  horaEstimada: string | null = null,
  salonId: number | null = null,
): LineaCalculada {
  const precio = new Prisma.Decimal(precioUnitario ?? 0);
  return {
    servicioId,
    salonId,
    descripcion,
    cantidad,
    modalidad: 'Normal',
    precioBase: null,
    precioUnitario: precio.toFixed(2),
    subtotal: precio.times(cantidad).toFixed(2),
    aCotizar: precioUnitario === null,
    horaEstimada,
  };
}

// RN-11: la línea de un servicio del catálogo guarda el precio base y la modalidad; el unitario es
// el base con el recargo. Sin precio base (tercerizado a cotizar) no hay recargo que aplicar.
function lineaDeServicio(
  servicio: { id: number; nombre: string },
  cantidad: number,
  precioBase: Prisma.Decimal | string | null,
  modalidad: ModalidadServicio,
  horaEstimada: string | null,
  descripcion: string = servicio.nombre,
): LineaCalculada {
  const base = precioBase === null ? null : new Prisma.Decimal(precioBase).toFixed(2);
  const unitario = base === null ? null : aplicarModalidad(base, modalidad);
  return {
    ...calcularLinea(servicio.id, descripcion, cantidad, unitario, horaEstimada),
    modalidad,
    precioBase: base,
  };
}

// RN-11: continuo o en mesa solo en los servicios que la admiten (hoy, los coffee breaks). Una
// línea que ya tenía esa modalidad la conserva aunque el servicio haya dejado de admitirla.
function exigirModalidadAdmitida(
  servicio: { nombre: string; admiteModalidad: boolean },
  modalidad: ModalidadServicio,
  modalidadAnterior?: ModalidadServicio,
) {
  if (modalidad !== 'Normal' && !servicio.admiteModalidad && modalidad !== modalidadAnterior) {
    throw ErrorApi.reglaNegocio(`"${servicio.nombre}" no admite elegir modalidad`);
  }
}

/**
 * RN-13: los precios del catálogo se proyectan a la fecha del evento con el porcentaje mensual,
 * compuesto, una vez por cada aumento que entra entre hoy y la fecha del evento. Los tercerizados no se proyectan
 * (RN-10) y uno a cotizar sigue sin precio. La cuenta es la de @confluens/shared, la misma que
 * muestran el cotizador y el editor.
 */
// RN-13 con tramos (HU-34): los aumentos que entran entre hoy y la fecha de
// referencia del presupuesto (la del último día, HU-50). Vacía: no se proyecta.
interface Proyeccion {
  aumentos: AumentoGeneral[];
}

function proyeccionCon(tramos: readonly TramoDeIncremento[], fechaEvento: string): Proyeccion {
  return { aumentos: aumentosEntre(tramos, hoyEnZonaEventos(), fechaEvento) };
}

async function proyeccionHasta(
  fechaEvento: string,
  repo: PresupuestosRepositorio,
): Promise<Proyeccion> {
  return proyeccionCon(await repo.obtenerTramosIncremento(), fechaEvento);
}

// El salón (y un servicio sin porcentaje propio) se proyecta con el porcentaje general.
function precioProyectado(precio: Prisma.Decimal, proyeccion: Proyeccion): string {
  return proyectarPrecioPorMeses(precio.toFixed(2), porcentajesGenerales(proyeccion.aumentos));
}

// El precio de un servicio del catálogo a la fecha del evento. Un tercerizado no se proyecta
// (RN-10); uno con porcentaje propio usa el suyo una vez por mes, en lugar del general (HU-34).
function precioVigenteDeServicio(
  servicio: {
    precio: Prisma.Decimal | null;
    tercerizado: boolean;
    porcentajeIncremento?: Prisma.Decimal | null;
  },
  proyeccion: Proyeccion,
): Prisma.Decimal | string | null {
  if (servicio.precio === null || servicio.tercerizado) return servicio.precio;
  return proyectarPrecioPorMeses(
    servicio.precio.toFixed(2),
    porcentajesDelServicio(proyeccion.aumentos, servicio.porcentajeIncremento?.toFixed(2)),
  );
}

/**
 * Cada hora pedida para un servicio tiene que caer dentro del horario del evento. Solo se puede
 * controlar cuando el evento ya está agendado: mientras está EnConsulta, `inicio` y `fin` son null
 * (el cliente eligió jornada y una hora de inicio estimada, nada más) y no hay contra qué validar,
 * así que se acepta cualquier HH:mm. Un evento que cruza la medianoche se deja pasar: el rango
 * daría vuelta y no vale la pena el caso.
 */
function exigirHorasDentroDelEvento(
  lineas: LineaCalculada[],
  inicio: Date | null,
  fin: Date | null,
  // «del evento» en uno de un día; «del jueves 14/05/2027» en uno de varios.
  delHorario = 'del evento',
): void {
  if (!inicio || !fin) return;
  const desde = minutosDeHora(horaDelEvento(inicio));
  const hasta = minutosDeHora(horaDelEvento(fin));
  if (desde >= hasta) return;
  for (const linea of lineas) {
    if (!linea.horaEstimada) continue;
    const minutos = minutosDeHora(linea.horaEstimada);
    if (minutos < desde || minutos > hasta) {
      throw ErrorApi.reglaNegocio(
        `La hora de "${linea.descripcion}" (${linea.horaEstimada}) queda fuera del horario ${delHorario}, que va de ${horaDelEvento(inicio)} a ${horaDelEvento(fin)}`,
      );
    }
  }
}

// El horario del día que trae el pedido (19/11/2026), si lo trae: el que se está editando.
function horarioDelPedido(dia: {
  inicio?: string | null;
  fin?: string | null;
}): { inicio: Date; fin: Date } | null {
  return dia.inicio && dia.fin ? { inicio: new Date(dia.inicio), fin: new Date(dia.fin) } : null;
}

// El editor vació el horario del día: inicio y fin en null (Franco, 10/12/2026). Sin los campos, en
// cambio, se mantiene el guardado.
function borraHorario(dia: { inicio?: string | null; fin?: string | null }): boolean {
  return dia.inicio === null && dia.fin === null;
}

// Lo que se guarda en un día de una consulta cuyo horario se borró.
const SIN_HORARIO = { inicio: null, fin: null };

// Un evento confirmado tiene el salón reservado en un horario: no se le puede borrar el de un día.
function exigirHorarioSiEstaConfirmado(
  dias: readonly { fecha: string; inicio?: string | null; fin?: string | null }[],
  confirmado: boolean,
): void {
  const sinHorario = confirmado ? dias.find(borraHorario) : undefined;
  if (sinHorario) {
    throw ErrorApi.reglaNegocio(
      `Un evento confirmado necesita el horario de cada día: falta el del ${textoDelDia(sinHorario.fecha)}`,
    );
  }
}

function descripcionSalon(nombre: string, jornada: TipoJornada): string {
  return `Salón ${nombre} (${jornada === 'completa' ? 'jornada completa' : 'media jornada'})`;
}

// El alquiler de un salón. Cantidad 1: el precio no es por persona, es fijo para el evento entero.
function lineaDeSalon(
  salon: { id: number; nombre: string },
  jornada: TipoJornada,
  precio: Prisma.Decimal | string | null,
): LineaCalculada {
  return calcularLinea(null, descripcionSalon(salon.nombre, jornada), 1, precio, null, salon.id);
}

// Las líneas del salón son las que tienen salonId. Antes se las identificaba como "la primera sin
// servicio", que también alcanzaba a los adicionales escritos a mano y no servía para un evento
// con varios salones.
function lineaDelSalon<T extends { salonId: number | null }>(lineas: T[]): T | undefined {
  return lineas.find((linea) => linea.salonId !== null);
}

export function jornadaDeLineaSalon(descripcion: string | undefined): TipoJornada {
  return descripcion?.endsWith('(media jornada)') ? 'media' : 'completa';
}

function precioDeSalon(
  salon: { precioJornadaCompleta: Prisma.Decimal; precioMediaJornada: Prisma.Decimal },
  jornada: TipoJornada,
): Prisma.Decimal {
  return jornada === 'completa' ? salon.precioJornadaCompleta : salon.precioMediaJornada;
}

// RN-04: un servicio se puede contratar para menos personas que el total del evento, pero no para
// más. Si se cobra por persona, su cantidad ES gente del evento. La web ya lo recorta mientras se
// escribe; esto es lo que lo hace valer también para un body armado a mano. La cantidad de un
// servicio con precio fijo son unidades (3 dispensers) y no tiene este techo.
function exigirCantidadPosible(
  servicio: { nombre: string; porPersona: boolean },
  cantidad: number,
  cantidadPersonas: number,
) {
  if (servicio.porPersona && cantidad > cantidadPersonas) {
    throw ErrorApi.reglaNegocio(
      `"${servicio.nombre}" se cobra por persona: no se puede contratar para ${cantidad} ` +
        `personas si al evento asisten ${cantidadPersonas}`,
    );
  }
}

// S-16: el horario estimado de un día cotizado, como se guarda en EventoDia (null si no vino).
function horarioEstimadoDe(dia: DiaCotizado) {
  return {
    horaInicioEstimada: dia.horaInicioEstimada ?? null,
    horaFinEstimada: dia.horaFinEstimada ?? null,
  };
}

/**
 * Genera un presupuesto estimado a partir de salón, fecha, cantidad de personas y servicios
 * seleccionados (HU-09). En una única operación: busca o crea el Cliente por correo, crea el
 * Evento en EnConsulta, y crea el Presupuesto en Estimado con el detalle línea por línea.
 *
 * Reglas aplicadas:
 * - Criterio 1: el total suma el precio del salón (según tipoJornada) más cada servicio por su
 *   cantidad, con una LineaPresupuesto por cada concepto.
 * - Criterio 2 / RN-04: cada línea de servicio usa la cantidad indicada por el RE, no
 *   necesariamente Evento.cantidadPersonas.
 * - Criterio 3 / RN-05: Salon y Servicio ya guardan sus precios sin IVA; no hay conversión acá.
 * - Criterio 4 (corregido el 24/09/2026, dominio.md): los servicios tercerizados suman al total
 *   como cualquier otro; lo que no reciben es el incremento mensual. Un tercerizado sin precio
 *   entra "a cotizar" (HU-11): sin importe y sin sumar.
 * - Criterio 5: se toman Salon.precioJornadaCompleta/precioMediaJornada y Servicio.precio
 *   vigentes al momento del pedido, proyectados a la fecha del evento (RN-13).
 * - RN-11: cada servicio lleva su modalidad; continuo o en mesa suman el recargo al precio base.
 * - Criterio 6: el Presupuesto nace en Estimado (default del schema, no se fija acá).
 * - HU-10 / RN-08: vence a los 10 días de la emisión (`venceEn`).
 * - HU-15: si `datos.solicitudId` viene, se vincula `Solicitud.eventoId` al evento recién creado
 *   (el RE "tomó" esa solicitud), para que el detalle del evento muestre los datos originales del
 *   formulario. Se valida antes de escribir nada que la solicitud exista y no esté ya tomada.
 *
 * `usuarioCliente` es el id de usuario de la sesión cuando quien cotiza es un CLIENTE (A1 de la
 * auditoría de seguridad): el cliente es el de su sesión y los datos de contacto del body se
 * ignoran. Sin eso, un cliente podía cargar eventos en la ficha de cualquier otro con solo saber
 * su correo, y crear fichas nuevas, que nacen por autorregistro o las da de alta el personal
 * (dominio.md). Además solo puede vincular sus propias solicitudes (A2). Para el personal, sin
 * `usuarioCliente`, se busca o crea el Cliente por correo como siempre; el panel usa
 * registrarConsultaManual, que elige el cliente de forma explícita.
 */
export async function generarPresupuesto(
  datos: CrearPresupuesto,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
  usuarioCliente?: number,
  enviar: (correo: Correo) => Promise<void> = enviarCorreo,
) {
  const clienteDeSesion =
    usuarioCliente === undefined ? null : await clienteDeLaSesion(usuarioCliente, repo);

  const presupuesto = await armarConsultaCorporativa(
    {
      // HU-50: un pedido de un solo día (los campos sueltos de siempre) es la franja de un día.
      dias: diasDeCotizacion(datos),
      horaInicioEstimada: datos.horaInicioEstimada,
      solicitudId: datos.solicitudId,
    },
    repo,
    clienteDeSesion?.id ?? null,
    async (tx) => {
      if (clienteDeSesion) return clienteDeSesion;
      const existente = await repo.buscarClientePorCorreo(datos.correo, tx);
      return (
        existente ??
        repo.crearCliente(
          { nombre: datos.nombre, telefono: datos.telefono, correo: datos.correo },
          tx,
        )
      );
    },
  );

  // Solo cuando el cliente confirma en el cotizador: si cotiza el personal, no sale correo. Sin
  // await: no frena la respuesta, y un fallo del envío no deshace la consulta ya guardada.
  if (clienteDeSesion) {
    void avisarConsultaRecibida(
      {
        nombre: clienteDeSesion.nombre,
        correo: clienteDeSesion.correo,
        telefono: clienteDeSesion.telefono,
        consultaId: presupuesto.id,
        tipo: 'Corporativo',
      },
      enviar,
    );
  }
  return presupuesto;
}

// Busca o crea, dentro de la transacción que crea la consulta, el cliente al que va.
type ResolverCliente = (tx: Prisma.TransactionClient) => Promise<{ id: number }>;

// Lo que define una consulta corporativa, venga del cotizador del cliente o del personal.
interface PedidoCorporativo {
  dias: DiaCotizado[];
  horaInicioEstimada?: string;
  solicitudId?: number;
}

/**
 * El cuerpo común de la consulta corporativa: la del cotizador (generarPresupuesto) y la que carga
 * el personal a mano (registrarConsultaManual). `clienteDeLaSolicitud` es el dueño que tiene que
 * tener la solicitud a vincular (null: cualquiera, cuando la vincula el personal).
 */
async function armarConsultaCorporativa(
  pedido: PedidoCorporativo,
  repo: PresupuestosRepositorio,
  clienteDeLaSolicitud: number | null,
  resolverCliente: ResolverCliente,
) {
  // HU-50: el evento tiene de 1 a 32 días y cada uno lleva sus salones, personas, jornada y
  // servicios.
  const { dias } = pedido;
  const ultimoDia = dias[dias.length - 1]!;

  // Validaciones de catálogo primero, sin escribir nada: si el pedido es inválido, no se crea un
  // Cliente ni un Evento huérfanos.
  // Un evento puede ocupar varios salones (ADR 0011). Se respeta el orden en que llegaron: la
  // primera línea de cada día es el primer salón elegido para ese día.
  const idsSalones = [...new Set(dias.flatMap((dia) => dia.salonIds))];
  const encontrados = new Map((await repo.buscarSalonesPorIds(idsSalones)).map((s) => [s.id, s]));
  const salonesDelDia = (dia: DiaCotizado) =>
    dia.salonIds.map((id) => {
      const salon = encontrados.get(id);
      if (!salon) throw ErrorApi.noEncontrado(`No existe el salón ${id}`);
      return salon;
    });
  // Se resuelven todos acá para que un salón inexistente falle antes de escribir nada.
  const salonesPorDia = dias.map(salonesDelDia);

  if (pedido.solicitudId !== undefined) {
    await exigirSolicitudDisponible(pedido.solicitudId, clienteDeLaSolicitud, repo);
  }

  const idsServicios = [...new Set(dias.flatMap((dia) => dia.servicios.map((s) => s.servicioId)))];
  const servicios = idsServicios.length > 0 ? await repo.buscarServiciosPorIds(idsServicios) : [];
  const serviciosPorId = new Map(servicios.map((s) => [s.id, s]));

  for (const dia of dias) {
    for (const seleccionado of dia.servicios) {
      const servicio = serviciosPorId.get(seleccionado.servicioId);
      if (!servicio) {
        throw ErrorApi.noEncontrado(`No existe el servicio ${seleccionado.servicioId}`);
      }
      if (!servicio.activo) {
        throw ErrorApi.reglaNegocio(`El servicio "${servicio.nombre}" no está activo`);
      }
      // RN-04: contra las personas de ESE día, no las de otro.
      exigirCantidadPosible(servicio, seleccionado.cantidad, dia.cantidadPersonas);
      exigirModalidadAdmitida(servicio, seleccionado.modalidad ?? 'Normal');
    }
  }

  // RN-13 con varios días: los precios se proyectan a la fecha del ÚLTIMO día, la referencia de
  // todo el presupuesto (decisión del PO, 12/11/2026).
  const proyeccion = await proyeccionHasta(ultimoDia.fecha, repo);
  const lineasPorDia = dias.map((dia, i) => {
    const lineasSalones = salonesPorDia[i]!.map((salon) =>
      lineaDeSalon(
        salon,
        dia.tipoJornada,
        precioProyectado(precioDeSalon(salon, dia.tipoJornada), proyeccion),
      ),
    );
    const lineasServicios = dia.servicios.map((seleccionado) => {
      // El bucle de validación de arriba ya garantizó que existe.
      const servicio = serviciosPorId.get(seleccionado.servicioId)!;
      return lineaDeServicio(
        servicio,
        seleccionado.cantidad,
        precioVigenteDeServicio(servicio, proyeccion),
        seleccionado.modalidad ?? 'Normal',
        seleccionado.horaEstimada ?? null,
      );
    });
    return [...lineasSalones, ...lineasServicios];
  });

  // Un solo total para todo el evento: la suma de todos los días.
  const total = sumarLineas(lineasPorDia.flat());

  const fechaEmision = new Date();

  return repo.crearEnTransaccion(async (tx) => {
    const cliente = await resolverCliente(tx);

    const [primerDia] = dias;
    const evento = await repo.crearEvento(
      {
        clienteId: cliente.id,
        fecha: new Date(primerDia!.fecha),
        cantidadPersonas: primerDia!.cantidadPersonas,
        tipo: 'Corporativo',
        tipoJornada: primerDia!.tipoJornada,
        // S-16: el horario de cada día va en su día. El del evento queda como el del primero, para
        // lo que todavía lee la hora del evento (la agenda, el PDF de un solo día, el agendar).
        horaInicioEstimada: pedido.horaInicioEstimada ?? primerDia!.horaInicioEstimada ?? null,
        horaFinEstimada: primerDia!.horaFinEstimada ?? null,
        horarioDelDia: horarioEstimadoDe(primerDia!),
      },
      tx,
    );

    let lineas: LineaNueva[];
    if (dias.length === 1) {
      await repo.reemplazarSalonesDelEvento(evento.id, primerDia!.salonIds, tx);
      lineas = lineasPorDia[0]!;
    } else {
      // Los días que siguen al primero se crean con el evento, y cada uno recibe sus salones y sus
      // líneas. El total y la seña son del evento, no de cada día.
      const creados = await repo.crearDiasDelEvento(
        evento.id,
        dias.slice(1).map((dia) => ({
          fecha: new Date(dia.fecha),
          cantidadPersonas: dia.cantidadPersonas,
          tipoJornada: dia.tipoJornada,
          ...horarioEstimadoDe(dia),
        })),
        tx,
      );
      const diaIdPorFecha = new Map(
        creados.map((dia) => [dia.fecha.toISOString().slice(0, 10), dia.id]),
      );
      lineas = [];
      const salonesDeLosDias: { diaId: number; salonIds: number[] }[] = [];
      for (const [i, dia] of dias.entries()) {
        const diaId = diaIdPorFecha.get(dia.fecha)!;
        salonesDeLosDias.push({ diaId, salonIds: dia.salonIds });
        lineas.push(...lineasPorDia[i]!.map((linea) => ({ ...linea, diaId })));
      }
      await repo.crearSalonesDeLosDias(evento.id, salonesDeLosDias, tx);
    }

    if (pedido.solicitudId !== undefined) {
      await vincularSolicitud(pedido.solicitudId, evento.id, repo, tx);
    }

    return repo.crearPresupuestoConLineas(
      {
        eventoId: evento.id,
        fechaEmision,
        venceEn: calcularVencimiento(fechaEmision),
        total: total.toFixed(2),
        lineas,
      },
      tx,
    );
  });
}

/**
 * Registra la consulta de un evento social (ADR 0008). Los eventos sociales son tan variables que
 * no pasan por el cotizador: el cliente cuenta fecha, personas, jornada, hora estimada y qué evento
 * es, y el Responsable de Eventos arma el presupuesto después.
 *
 * - El cliente es el de la sesión; nunca se crea una ficha (la crea el registro o el personal).
 * - Crea el evento EnConsulta, tipo Social y sin salón, y su único presupuesto (decisión del PO,
 *   06/10/2026) en Estimado, sin líneas, en 0 y sin vencimiento: la vigencia de 10 días arranca
 *   cuando el personal lo arma (decisión del PO, 07/10/2026).
 * - Si viene `solicitudId`, la vincula igual que generarPresupuesto.
 */
export async function registrarConsultaSocial(
  usuarioId: number,
  datos: CrearConsultaSocial,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
  enviar: (correo: Correo) => Promise<void> = enviarCorreo,
) {
  const cliente = await clienteDeLaSesion(usuarioId, repo);

  if (datos.solicitudId !== undefined) {
    await exigirSolicitudDisponible(datos.solicitudId, cliente.id, repo);
  }

  const presupuesto = await armarConsultaSocial(datos, repo, async () => cliente);

  // Igual que en el cotizador: sin await y sin que un fallo del envío deshaga la consulta.
  void avisarConsultaRecibida(
    {
      nombre: cliente.nombre,
      correo: cliente.correo,
      telefono: cliente.telefono,
      consultaId: presupuesto.id,
      tipo: 'Social',
    },
    enviar,
  );
  return presupuesto;
}

// El cuerpo común de la consulta social: la que manda el cliente y la que carga el personal. La
// solicitud, si viene, ya se validó antes.
async function armarConsultaSocial(
  datos: CrearConsultaSocial,
  repo: PresupuestosRepositorio,
  resolverCliente: ResolverCliente,
) {
  return repo.crearEnTransaccion(async (tx) => {
    const cliente = await resolverCliente(tx);
    const evento = await repo.crearEvento(
      {
        clienteId: cliente.id,
        fecha: new Date(datos.fecha),
        cantidadPersonas: datos.cantidadPersonas,
        tipo: 'Social',
        tipoSocial: datos.tipoSocial,
        tipoSocialDetalle: datos.tipoSocial === 'Otro' ? datos.tipoSocialDetalle : null,
        tipoJornada: datos.tipoJornada,
        horaInicioEstimada: datos.horaInicioEstimada ?? null,
        horaFinEstimada: datos.horaFinEstimada ?? null,
        // Sin texto (o solo espacios, que el esquema ya recorta) no se guarda nada.
        comentariosCliente: datos.comentarios || null,
      },
      tx,
    );
    // HU-50: con `fechaFin` el evento dura varios días. Cada día que sigue al primero entra vacío,
    // con las mismas personas y jornada que pidió el cliente; las horas estimadas valen para todos
    // y el Responsable de Eventos arma el detalle de cada día al armar el presupuesto.
    if (datos.fechaFin && datos.fechaFin !== datos.fecha) {
      await repo.crearDiasDelEvento(
        evento.id,
        fechasDeLaFranja(datos.fecha, datos.fechaFin)
          .slice(1)
          .map((fecha) => ({
            fecha: new Date(fecha),
            cantidadPersonas: datos.cantidadPersonas,
            tipoJornada: datos.tipoJornada,
          })),
        tx,
      );
    }

    if (datos.solicitudId !== undefined) {
      await vincularSolicitud(datos.solicitudId, evento.id, repo, tx);
    }

    return repo.crearPresupuestoConLineas(
      { eventoId: evento.id, fechaEmision: new Date(), venceEn: null, total: '0.00', lineas: [] },
      tx,
    );
  });
}

/**
 * El personal carga a mano una consulta que le llegó por teléfono, WhatsApp o en persona
 * (dominio.md, «Alta de clientes por el personal»). Es la misma consulta que arma el cliente desde
 * el cotizador, corporativa o social, con el cliente elegido en el buscador o dado de alta en el
 * mismo formulario. Todo va en una transacción: si la consulta no se puede crear, tampoco queda el
 * cliente nuevo.
 *
 * - Cliente existente: tiene que existir (404).
 * - Cliente nuevo: nace sin cuenta. Si ya hay uno con ese correo, sin distinguir mayúsculas, se
 *   rechaza (409) para no duplicar la ficha: hay que buscarlo y elegirlo.
 * - No toma una Solicitud ni le manda el correo de «consulta recibida» al cliente: la cargó el
 *   personal, que ya habló con él (decisión de Franco, 30/11/2026).
 */
export async function registrarConsultaManual(
  datos: CrearConsultaManual,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
) {
  const resolverCliente = await resolverClienteDeConsulta(datos.cliente, repo);
  if (datos.tipo === 'Corporativo') {
    return armarConsultaCorporativa(datos.consulta, repo, null, resolverCliente);
  }
  return armarConsultaSocial(datos.consulta, repo, resolverCliente);
}

// El cliente de la consulta manual. Lo que se puede controlar sin escribir se controla antes de la
// transacción, así un cliente inexistente o un correo repetido no llegan a validar el catálogo.
async function resolverClienteDeConsulta(
  cliente: ClienteDeConsulta,
  repo: PresupuestosRepositorio,
): Promise<ResolverCliente> {
  if ('clienteId' in cliente) {
    const existente = await repo.buscarClientePorId(cliente.clienteId);
    if (!existente) throw ErrorApi.noEncontrado(`No existe el cliente ${cliente.clienteId}`);
    return async () => existente;
  }
  const { nuevo } = cliente;
  const correoRepetido = () =>
    ErrorApi.conflicto(
      `Ya hay un cliente con el correo ${nuevo.correo}: buscalo y elegilo en vez de cargarlo de nuevo`,
    );
  if (await repo.buscarClientePorCorreoSinMayusculas(nuevo.correo)) throw correoRepetido();
  return async (tx) => {
    // Otra vez dentro de la transacción, por si alguien lo cargó entre medio.
    if (await repo.buscarClientePorCorreoSinMayusculas(nuevo.correo, tx)) throw correoRepetido();
    return repo.crearCliente(
      {
        nombre: nuevo.nombre,
        apellido: nuevo.apellido ?? null,
        telefono: nuevo.telefono,
        correo: nuevo.correo,
      },
      tx,
    );
  };
}

async function clienteDeLaSesion(usuarioId: number, repo: PresupuestosRepositorio) {
  const cliente = await repo.buscarClientePorUsuarioId(usuarioId);
  if (!cliente) throw ErrorApi.noEncontrado('La sesión no corresponde a un cliente');
  return cliente;
}

/**
 * La solicitud tiene que existir y no estar tomada. Si quien la vincula es un cliente
 * (`clienteId`), además tiene que ser suya (A2 de la auditoría de seguridad): si no, un cliente
 * podía recorrer ids y quedarse con solicitudes ajenas. Una ajena responde lo mismo que una
 * inexistente, para no confirmar que el id existe.
 */
async function exigirSolicitudDisponible(
  solicitudId: number,
  clienteId: number | null,
  repo: PresupuestosRepositorio,
) {
  const solicitud = await repo.buscarSolicitud(solicitudId);
  if (!solicitud || (clienteId !== null && solicitud.clienteId !== clienteId)) {
    throw ErrorApi.noEncontrado(`No existe la solicitud ${solicitudId}`);
  }
  if (solicitud.eventoId !== null) {
    throw ErrorApi.conflicto(`La solicitud ${solicitudId} ya fue tomada`);
  }
}

// La vinculación solo toca solicitudes todavía libres: si otra transacción la tomó entre la
// validación de arriba y este punto, no se pisa su evento y se responde el mismo 409.
async function vincularSolicitud(
  solicitudId: number,
  eventoId: number,
  repo: PresupuestosRepositorio,
  tx: Prisma.TransactionClient,
) {
  const vinculadas = await repo.vincularSolicitudAEvento(solicitudId, eventoId, tx);
  if (vinculadas === 0) {
    throw ErrorApi.conflicto(`La solicitud ${solicitudId} ya fue tomada`);
  }
}

/**
 * El presupuesto vacío de un evento que no tiene ninguno. Es lo mismo que la consulta social crea
 * junto con el evento (ADR 0008), pero para un evento que ya existe: sin él no hay nada que abrir
 * en el detalle de la consulta ni base de cobro contra la que registrar pagos.
 *
 * Nace sin líneas, con total 0 y `venceEn` en null —«sin armar»—: los 10 días de RN-08 empiezan a
 * contar recién cuando el personal lo guarda con algo adentro.
 */
export async function crearPresupuestoDeEvento(
  eventoId: number,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
) {
  const evento = await repo.buscarEventoConPresupuestos(eventoId);
  if (!evento) throw ErrorApi.noEncontrado(`No existe el evento ${eventoId}`);

  // Solo un evento EnConsulta: el presupuesto nace Estimado, y un Estimado sobre un evento ya
  // reservado o cobrado es un estado que la máquina de dominio.md no contempla (y que la consulta
  // ni siquiera dejaría editar). Un Cancelado tampoco: liberó el salón y no vuelve atrás.
  if (evento.estado !== 'EnConsulta') {
    throw ErrorApi.conflicto(
      `El evento ${eventoId} no está en consulta: no se le puede armar un presupuesto`,
    );
  }
  // Los Cancelado no cuentan: un presupuesto dado de baja no es el presupuesto del evento.
  if (evento.presupuestos.some((presupuesto) => presupuesto.estado !== 'Cancelado')) {
    throw ErrorApi.conflicto(`El evento ${eventoId} ya tiene un presupuesto`);
  }

  return repo.crearPresupuestoConLineas({
    eventoId,
    fechaEmision: new Date(),
    venceEn: null,
    total: '0.00',
    lineas: [],
  });
}

// HU-50: los salones de un evento están por día, así que uno que se usa varios días aparece varias
// veces. Para el resumen del evento cuenta una sola vez, en el orden en que aparece.
function salonesUnicos<T extends { salon: { id: number } }>(filas: T[]): T[] {
  const vistos = new Set<number>();
  return filas.filter(({ salon }) => (vistos.has(salon.id) ? false : !!vistos.add(salon.id)));
}

// HU-10: listado del personal con sus filtros. Mapea a PresupuestoListado para que los tipos de
// Prisma no lleguen a la web: importes como string y la fecha del evento como YYYY-MM-DD.
export async function listarPresupuestos(
  filtros: FiltrosPresupuestos,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<PresupuestoListado[]> {
  const presupuestos = await repo.obtenerPresupuestos(filtros);
  return presupuestos.map(({ evento, ...presupuesto }) => ({
    id: presupuesto.id,
    eventoId: presupuesto.eventoId,
    estado: presupuesto.estado,
    fechaEmision: presupuesto.fechaEmision.toISOString(),
    venceEn: presupuesto.venceEn?.toISOString() ?? null,
    total: presupuesto.total.toFixed(2),
    fechaEvento: evento.fecha.toISOString().slice(0, 10),
    // Sin fecha de fin (un evento armado a mano en un test), dura un solo día.
    fechaFinEvento: (evento.fechaFin ?? evento.fecha).toISOString().slice(0, 10),
    tipo: evento.tipo,
    tipoSocial: evento.tipoSocial,
    tipoSocialDetalle: evento.tipoSocialDetalle,
    cliente: evento.cliente,
    salones: salonesUnicos(evento.salones).map(({ salon }) => salon),
    avisoRecepcionEn: presupuesto.avisoRecepcionEn?.toISOString() ?? null,
    envioFormalEn: presupuesto.envioFormalEn?.toISOString() ?? null,
    cambioTrasEnvioEn: presupuesto.cambioTrasEnvioEn?.toISOString() ?? null,
    // Con la seña los precios no cambian: un Confirmado no muestra el aviso aunque le quede la marca.
    preciosDesactualizadosEn:
      presupuesto.estado === 'Estimado' && evento.estado === 'EnConsulta'
        ? (presupuesto.preciosDesactualizadosEn?.toISOString() ?? null)
        : null,
  }));
}

type PresupuestoDetalladoRepo = NonNullable<
  Awaited<ReturnType<PresupuestosRepositorio['buscarPresupuestoDetallado']>>
>;

// El aviso de reenvío (Franco, 01/12/2026): cada línea cuyo subtotal no es el del PDF que tiene el
// cliente, para que vea todos los cambios y no solo el último. Se emparejan por descripción, en
// orden; una línea que no estaba en el PDF va con `antes` null y una que ya no está, con `ahora` null.
export function lineasQueCambiaron(
  enviadas: readonly LineaEnviada[],
  actuales: readonly { descripcion: string; subtotal: Prisma.Decimal }[],
): LineaCambiada[] {
  const pendientes = [...enviadas];
  const cambiadas: LineaCambiada[] = [];
  for (const linea of actuales) {
    const ahora = linea.subtotal.toFixed(2);
    const indice = pendientes.findIndex((enviada) => enviada.descripcion === linea.descripcion);
    const enviada = indice === -1 ? undefined : pendientes.splice(indice, 1)[0];
    const antes = enviada ? new Prisma.Decimal(enviada.subtotal).toFixed(2) : null;
    if (antes !== ahora) cambiadas.push({ descripcion: linea.descripcion, antes, ahora });
  }
  for (const enviada of pendientes) {
    const antes = new Prisma.Decimal(enviada.subtotal).toFixed(2);
    cambiadas.push({ descripcion: enviada.descripcion, antes, ahora: null });
  }
  return cambiadas;
}

function mapearConsulta(
  presupuesto: PresupuestoDetalladoRepo,
  enviado: { total: string; lineas: LineaEnviada[] } | null = null,
  preciosDesactualizados: ConsultaDetallada['preciosDesactualizados'] = null,
): ConsultaDetallada {
  const { evento } = presupuesto;
  const lineaSalon = lineaDelSalon(presupuesto.lineas);
  return {
    id: presupuesto.id,
    estado: presupuesto.estado,
    fechaEmision: presupuesto.fechaEmision.toISOString(),
    venceEn: presupuesto.venceEn?.toISOString() ?? null,
    total: presupuesto.total.toFixed(2),
    requiereFactura: presupuesto.requiereFactura,
    // Los eventos anteriores a ADR 0008 no guardan la jornada: sale de la línea del salón.
    tipoJornada: evento.tipoJornada ?? jornadaDeLineaSalon(lineaSalon?.descripcion),
    avisoRecepcionEn: presupuesto.avisoRecepcionEn?.toISOString() ?? null,
    envioFormalEn: presupuesto.envioFormalEn?.toISOString() ?? null,
    cambioTrasEnvio: presupuesto.cambioTrasEnvioEn
      ? {
          en: presupuesto.cambioTrasEnvioEn.toISOString(),
          totalEnviado: enviado?.total ?? null,
          lineas: enviado ? lineasQueCambiaron(enviado.lineas, presupuesto.lineas) : [],
        }
      : null,
    preciosDesactualizados,
    evento: {
      id: evento.id,
      estado: evento.estado,
      fecha: evento.fecha.toISOString().slice(0, 10),
      fechaFin: evento.fechaFin.toISOString().slice(0, 10),
      cantidadPersonas: evento.cantidadPersonas,
      tipo: evento.tipo,
      tipoSocial: evento.tipoSocial,
      tipoSocialDetalle: evento.tipoSocialDetalle,
      horaInicioEstimada: evento.horaInicioEstimada,
      horaFinEstimada: evento.horaFinEstimada,
      comentariosCliente: evento.comentariosCliente,
      observacionesComanda: evento.observacionesComanda,
      inicio: evento.inicio?.toISOString() ?? null,
      fin: evento.fin?.toISOString() ?? null,
    },
    cliente: {
      id: evento.cliente.id,
      nombre: evento.cliente.nombre,
      apellido: evento.cliente.apellido,
      correo: evento.cliente.correo,
      telefono: evento.cliente.telefono,
      etiqueta: evento.cliente.etiqueta,
    },
    // HU-50: los días del evento, cada uno con sus salones. Los de un evento de un solo día son los
    // de siempre, dentro de su único día.
    dias: evento.dias.map((dia) => ({
      id: dia.id,
      fecha: dia.fecha.toISOString().slice(0, 10),
      cantidadPersonas: dia.cantidadPersonas,
      tipoJornada: dia.tipoJornada,
      inicio: dia.inicio?.toISOString() ?? null,
      fin: dia.fin?.toISOString() ?? null,
      horaInicioEstimada: dia.horaInicioEstimada,
      horaFinEstimada: dia.horaFinEstimada,
      salones: dia.salones.map((fila) => ({
        id: fila.salon.id,
        nombre: fila.salon.nombre,
        capacidadMaxima: fila.salon.capacidadMaxima,
        distribucion: armadoDe(fila),
      })),
    })),
    // Los de todo el evento, con la distribución que tiene armada cada uno (ADR 0011). Un salón que
    // se usa varios días cuenta una sola vez.
    salones: salonesUnicos(evento.salones).map((fila) => ({
      id: fila.salon.id,
      nombre: fila.salon.nombre,
      capacidadMaxima: fila.salon.capacidadMaxima,
      distribucion: armadoDe(fila),
    })),
    lineas: presupuesto.lineas.map(({ servicio, ...linea }) => ({
      id: linea.id,
      presupuestoId: linea.presupuestoId,
      diaId: linea.diaId,
      servicioId: linea.servicioId,
      descripcion: linea.descripcion,
      cantidad: linea.cantidad,
      precioUnitario: linea.precioUnitario.toFixed(2),
      subtotal: linea.subtotal.toFixed(2),
      modalidad: linea.modalidad,
      precioBase: linea.precioBase?.toFixed(2) ?? null,
      aCotizar: linea.aCotizar,
      horaEstimada: linea.horaEstimada,
      observacion: linea.observacion,
      salonId: linea.salonId,
      tipo: linea.salonId !== null ? 'salon' : linea.servicioId === null ? 'adicional' : 'servicio',
      tercerizado: servicio?.tercerizado ?? false,
      admiteModalidad: servicio?.admiteModalidad ?? false,
    })),
  };
}

async function buscarOFallar(id: number, repo: PresupuestosRepositorio) {
  const presupuesto = await repo.buscarPresupuestoDetallado(id);
  if (!presupuesto) throw ErrorApi.noEncontrado(`No existe el presupuesto ${id}`);
  return presupuesto;
}

// HU-12: solo se tocan las consultas en curso (Estimado o Expirado) de un evento que sigue en
// consulta. Un Confirmado ya pasó a la agenda y un Cancelado se dio de baja.
function exigirConsultaEnCurso(presupuesto: PresupuestoDetalladoRepo, accion: string) {
  if (presupuesto.estado !== 'Estimado' && presupuesto.estado !== 'Expirado') {
    throw ErrorApi.conflicto(`No se puede ${accion} un presupuesto ${presupuesto.estado}`);
  }
  if (presupuesto.evento.estado !== 'EnConsulta') {
    throw ErrorApi.conflicto(
      `No se puede ${accion} el presupuesto de un evento ${presupuesto.evento.estado}`,
    );
  }
}

// RN-09: el Responsable de Eventos puede modificar en todo momento, también un evento ya
// confirmado (decisión de Franco, 08/10/2026). Es el presupuesto Confirmado de un evento que sigue
// ocupando el salón; uno Cancelado ya no se toca.
function esConfirmadoVigente(presupuesto: PresupuestoDetalladoRepo): boolean {
  return (
    presupuesto.estado === 'Confirmado' &&
    (presupuesto.evento.estado === 'Reservado' || presupuesto.evento.estado === 'Cobrado')
  );
}

// Lo leído antes de abrir la transacción puede haber cambiado: un pago pudo reservar el evento.
async function bloquearSinCambios(
  presupuesto: { eventoId: number; evento: { estado: string } },
  repo: PresupuestosRepositorio,
  tx: Prisma.TransactionClient,
) {
  const actual = await repo.bloquearEvento(presupuesto.eventoId, tx);
  if (actual.estado !== presupuesto.evento.estado) {
    throw ErrorApi.conflicto(
      'El evento cambió mientras lo editabas. Volvé a abrirlo y revisá los datos',
    );
  }
}

/**
 * El estado de un evento ya confirmado contra su total nuevo. **HU-52:** si el total queda por debajo
 * de lo pagado, la diferencia se aparta como excedente, pero solo si el pedido confirma ese mismo
 * importe: si no, `409` con el importe para mostrarlo.
 */
async function estadoSegunLoPagado(
  datos: { eventoId: number; base: Prisma.Decimal; confirmado: string | undefined },
  repo: PresupuestosRepositorio,
  tx: Prisma.TransactionClient,
) {
  const { eventoId, base, confirmado } = datos;
  const pagado = new Prisma.Decimal((await repo.sumarPagos(eventoId, tx)) ?? 0);
  const apartado = new Prisma.Decimal((await repo.sumarExcedente(eventoId, tx)) ?? 0);
  const excedente = calcularExcedente(pagado, apartado, base);
  if (excedente.greaterThan(apartado)) {
    const importe = excedente.toFixed(2);
    if (!confirmado || !excedente.equals(confirmado)) {
      throw ErrorApi.conflicto(
        `El total queda por debajo de lo pagado, con un excedente de ${formatearPesos(excedente)}. ` +
          'Lo que agregues después se paga completo y no se descuenta de este excedente.',
        [{ campo: 'excedenteConfirmado', mensaje: importe }],
      );
    }
    await repo.apartarExcedente(eventoId, excedente.minus(apartado), tx);
  }
  return alcanza(pagado.minus(excedente), base, PORCENTAJE_TOTAL) ? 'Cobrado' : 'Reservado';
}

const formatearPesos = (importe: Prisma.Decimal) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(importe.toNumber());

/**
 * Un evento confirmado, o una consulta ya agendada, tiene horario (inicio y fin). Si cambia la fecha,
 * el horario se corre los mismos días y conserva las horas. Que la franja nueva esté libre lo controla la restricción
 * EXCLUDE al guardar (RN-12). La distribución de cada salón no se toca acá: ver
 * \`armadosHeredados\`.
 */
function reubicarHorario(
  evento: PresupuestoDetalladoRepo['evento'],
  datos: { fecha: string },
): { inicio?: Date; fin?: Date } {
  const corrimiento = new Date(datos.fecha).getTime() - evento.fecha.getTime();
  return corrimiento !== 0 && evento.inicio && evento.fin
    ? {
        inicio: new Date(evento.inicio.getTime() + corrimiento),
        fin: new Date(evento.fin.getTime() + corrimiento),
      }
    : {};
}

/**
 * La distribución elegida para cada salón, día por día, tiene que ser de ese salón. «Otro» no se
 * controla: es un texto escrito a mano.
 */
async function exigirDistribucionesDeSusSalones(
  dias: readonly { fecha: string; salones: readonly SalonModificado[] }[],
  salones: ReadonlyMap<number, { nombre: string }>,
  repo: PresupuestosRepositorio,
): Promise<void> {
  const ids = [
    ...new Set(
      dias.flatMap((dia) =>
        dia.salones.flatMap((s) => (s.distribucionId ? [s.distribucionId] : [])),
      ),
    ),
  ];
  if (ids.length === 0) return;
  const distribuciones = new Map(
    (await repo.buscarDistribucionesPorIds(ids)).map((d) => [d.id, d]),
  );
  for (const dia of dias) {
    for (const { salonId, distribucionId } of dia.salones) {
      if (distribucionId === undefined) continue;
      if (distribuciones.get(distribucionId)?.salonId !== salonId) {
        throw ErrorApi.reglaNegocio(
          `La distribución elegida el ${textoDelDia(dia.fecha)} no es del salón ${salones.get(salonId)!.nombre}`,
        );
      }
    }
  }
}

/**
 * Lo que el pedido fija como armado de cada salón: una distribución del salón o «Otro», el armado
 * escrito a mano (Franco, 10/12/2026). Un salón sin ninguno de los dos conserva el que tenía.
 */
function armadosDelPedido(
  salones: readonly SalonModificado[],
): Map<number, { distribucionId: number | null; distribucionOtra: string | null }> {
  const armados = new Map<
    number,
    { distribucionId: number | null; distribucionOtra: string | null }
  >();
  for (const { salonId, distribucionId, distribucionOtra } of salones) {
    if (distribucionId) armados.set(salonId, { distribucionId, distribucionOtra: null });
    else if (distribucionOtra) armados.set(salonId, { distribucionId: null, distribucionOtra });
  }
  return armados;
}

/**
 * Un salón que entra a un evento ya armado hereda el armado del mismo nombre, si lo tiene:
 * cambiar Paraná por Pucará en un evento con Banquete deja a Pucará también en Banquete. Sin esto
 * un evento confirmado quedaría con un salón sin distribución. Se toma el armado del primer salón
 * que tenga uno. Los salones que ya estaban conservan el suyo (los mantiene el repositorio).
 */
async function armadosHeredados(
  evento: PresupuestoDetalladoRepo['evento'],
  salonIds: number[],
  repo: PresupuestosRepositorio,
): Promise<Map<number, number>> {
  const heredados = new Map<number, number>();
  const nombreDelArmado = evento.salones.find((s) => s.distribucion)?.distribucion?.nombre;
  if (!nombreDelArmado) return heredados;

  const yaEstaban = new Set(evento.salones.map((s) => s.salonId));
  for (const salonId of salonIds.filter((id) => !yaEstaban.has(id))) {
    const distribucion = await repo.buscarDistribucionPorNombre(salonId, nombreDelArmado);
    if (distribucion) heredados.set(salonId, distribucion.id);
  }
  return heredados;
}

/**
 * Aviso preventivo de una consulta (HU-50, RN-12): por cada día y salón de la consulta, los eventos
 * reservados o cobrados que ya ocupan ese salón ese día, con su horario. La consulta no bloquea el
 * salón: es para que el Responsable de Eventos lo vea y hable con el cliente antes de reservar. Solo
 * tiene sentido mientras el evento está en consulta; uno ya reservado ya pasó el control.
 */
// Un día del evento con los salones que el personal tiene en pantalla, guardados o no (A5).
export interface DiaEnPantalla {
  fecha: string;
  salonIds: number[];
}

/**
 * El aviso preventivo de choques de una consulta (HU-50): los salones que otros eventos reservados
 * ya ocupan en sus días. Con `enPantalla` se calcula con lo que el personal está editando —un
 * salón recién agregado avisa antes de guardar (A5 del Sprint 6)—; sin él, con lo guardado.
 */
export async function obtenerChoquesDeConsulta(
  id: number,
  enPantalla?: DiaEnPantalla[],
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<ChoquesDeConsulta> {
  const presupuesto = await buscarOFallar(id, repo);
  const dias =
    enPantalla ??
    presupuesto.evento.dias.map((dia) => ({
      fecha: dia.fecha.toISOString().slice(0, 10),
      salonIds: dia.salones.map(({ salon }) => salon.id),
    }));
  const choques =
    presupuesto.evento.estado === 'EnConsulta'
      ? await repo.buscarSalonesOcupadosPorDia({ eventoId: presupuesto.eventoId, dias })
      : [];
  return { dias: dias.length, choques };
}

export async function obtenerConsulta(
  id: number,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<ConsultaDetallada> {
  const presupuesto = await buscarOFallar(id, repo);
  // Cambió el precio después de mandar el PDF (Franco, 01/12/2026): el presupuesto que tiene el
  // cliente, para mostrar el total y cada línea que cambió.
  const enviado =
    presupuesto.cambioTrasEnvioEn && presupuesto.envioFormalEn
      ? await repo.presupuestoAlEnviarElPdf(id, presupuesto.envioFormalEn)
      : null;
  // Cambió el catálogo y el presupuesto quedó con los precios anteriores (Franco, 10/12/2026): el
  // comparativo solo se arma si tiene la marca.
  const preciosDesactualizados = presupuesto.preciosDesactualizadosEn
    ? await preciosDesactualizadosDe(id, repo)
    : null;
  return mapearConsulta(presupuesto, enviado, preciosDesactualizados);
}

// ADR 0008: el tipo que queda después de modificar. Sin `tipo` en el pedido se mantiene el del
// evento; lo mismo con el tipo social y su detalle. Un corporativo necesita salón y un social, su
// tipo social ("Otro" con su detalle).
function resolverTipo(
  datos: Pick<ModificarPresupuesto, 'tipo' | 'tipoSocial' | 'tipoSocialDetalle'>,
  evento: PresupuestoDetalladoRepo['evento'],
  // Hay salón en la consulta (con varios días, en cada uno): un corporativo lo necesita.
  haySalones: boolean,
) {
  const tipo = datos.tipo ?? evento.tipo;
  if (tipo === 'Corporativo') {
    if (!haySalones) {
      throw ErrorApi.reglaNegocio('Un evento corporativo necesita al menos un salón');
    }
    return { tipo, tipoSocial: null, tipoSocialDetalle: null };
  }
  const tipoSocial = datos.tipoSocial !== undefined ? datos.tipoSocial : evento.tipoSocial;
  if (!tipoSocial) throw ErrorApi.reglaNegocio('Elegí qué tipo de evento social es');
  const tipoSocialDetalle =
    tipoSocial === 'Otro'
      ? datos.tipoSocialDetalle !== undefined
        ? datos.tipoSocialDetalle
        : evento.tipoSocialDetalle
      : null;
  if (tipoSocial === 'Otro' && !tipoSocialDetalle) {
    throw ErrorApi.reglaNegocio('Contanos qué evento es');
  }
  return { tipo, tipoSocial, tipoSocialDetalle };
}

// HU-50: el contexto con el que se calculan las líneas de un día al modificar una consulta: lo que
// se leyó del catálogo y la proyección de precios (RN-13) a la fecha de referencia del evento.
interface ContextoDeLineas {
  catalogo: Map<number, ServicioDelCatalogo>;
  salones: Map<number, SalonDelCatalogo>;
  proyeccion: Proyeccion;
  // La fecha de referencia cambió: lo que no trae precio explícito toma el de la fecha nueva en vez
  // del congelado (HU-54).
  cambioFecha: boolean;
}
type ServicioDelCatalogo = Awaited<
  ReturnType<PresupuestosRepositorio['buscarServiciosPorIds']>
>[number];
type SalonDelCatalogo = Awaited<ReturnType<PresupuestosRepositorio['buscarSalonesPorIds']>>[number];
type LineaGuardada = PresupuestoDetalladoRepo['lineas'][number];

/**
 * Las líneas de UN día de una consulta que se modifica: sus salones, sus servicios y sus adicionales,
 * con el precio congelado de lo que ya tenía (`lineasPrevias`, las de ese mismo día) y el vigente de
 * lo nuevo. Un evento de un solo día la usa con todas las líneas del presupuesto.
 */
function lineasDeModificacion(
  dia: Pick<
    DiaModificado,
    'cantidadPersonas' | 'tipoJornada' | 'salones' | 'servicios' | 'adicionales'
  >,
  lineasPrevias: LineaGuardada[],
  { catalogo, salones, proyeccion, cambioFecha }: ContextoDeLineas,
): LineaCalculada[] {
  // Un servicio puede estar más de una vez, una por modalidad (RN-11). La línea anterior de un
  // servicio elegido es la de su misma modalidad; si no la hay pero el servicio tenía una sola
  // línea, es esa con la modalidad cambiada, y conserva su precio base.
  const lineasDeServicio = lineasPrevias.filter((linea) => linea.servicioId !== null);
  const lineaAnterior = (servicioId: number, modalidad: ModalidadServicio) => {
    const delServicio = lineasDeServicio.filter((linea) => linea.servicioId === servicioId);
    return (
      delServicio.find((linea) => linea.modalidad === modalidad) ??
      (delServicio.length === 1 ? delServicio[0] : undefined)
    );
  };

  const lineasServicios = dia.servicios.map((elegido) => {
    const servicio = catalogo.get(elegido.servicioId);
    if (!servicio) throw ErrorApi.noEncontrado(`No existe el servicio ${elegido.servicioId}`);
    const modalidad = elegido.modalidad ?? 'Normal';
    const anterior = lineaAnterior(elegido.servicioId, modalidad);
    if (!anterior && !servicio.activo) {
      throw ErrorApi.reglaNegocio(`El servicio "${servicio.nombre}" no está activo`);
    }
    exigirCantidadPosible(servicio, elegido.cantidad, dia.cantidadPersonas);
    exigirModalidadAdmitida(servicio, modalidad, anterior?.modalidad);
    // Lo que ya tenía precio conserva su precio base; lo nuevo, y lo que seguía a cotizar, toma el
    // del catálogo proyectado a la fecha (RN-13), que también puede ser null (sigue a cotizar).
    // Cambiar la modalidad no cambia el base: el recargo se vuelve a calcular sobre él (RN-11).
    const congelado =
      anterior && !anterior.aCotizar && !cambioFecha
        ? (anterior.precioBase ?? anterior.precioUnitario)
        : undefined;
    const precioBase =
      elegido.precioUnitario ?? congelado ?? precioVigenteDeServicio(servicio, proyeccion);
    return lineaDeServicio(
      servicio,
      elegido.cantidad,
      precioBase,
      modalidad,
      elegido.horaEstimada ?? null,
      anterior?.descripcion ?? servicio.nombre,
    );
  });

  // Cada salón conserva su precio congelado si ya estaba y no cambió la jornada; si es nuevo, o si
  // la jornada cambió, toma el vigente. Un precioUnitario explícito es un ajuste comercial (RN-03).
  const salonesAnteriores = new Map(
    lineasPrevias.filter((linea) => linea.salonId !== null).map((linea) => [linea.salonId!, linea]),
  );
  const lineasSalones = dia.salones.map((elegido) => {
    const salon = salones.get(elegido.salonId)!;
    const anterior = salonesAnteriores.get(elegido.salonId);
    const mismaJornada =
      !!anterior && jornadaDeLineaSalon(anterior.descripcion) === dia.tipoJornada;
    const congelado = mismaJornada && !cambioFecha ? anterior.precioUnitario : undefined;
    return lineaDeSalon(
      salon,
      dia.tipoJornada,
      elegido.precioUnitario ??
        congelado ??
        precioProyectado(precioDeSalon(salon, dia.tipoJornada), proyeccion),
    );
  });

  // HU-51: los servicios propios del evento, cada uno con su observación.
  const adicionales = dia.adicionales.map((adicional) => ({
    ...calcularLinea(
      null,
      adicional.descripcion,
      adicional.cantidad,
      adicional.precioUnitario,
      adicional.horaEstimada ?? null,
    ),
    observacion: adicional.observacion ?? null,
  }));

  return [...lineasSalones, ...lineasServicios, ...adicionales];
}

/**
 * Modifica una consulta después de hablar con el cliente (HU-12). Recibe el estado completo:
 * fecha, salón, personas, jornada y servicios, y también el tipo de evento y la hora estimada
 * (ADR 0008).
 *
 * - Estimado o Expirado con el evento EnConsulta, o Confirmado con el evento Reservado o Cobrado
 *   (RN-09). Cualquier otro caso, 409.
 * - Un servicio que ya estaba conserva su precio congelado; uno nuevo toma el vigente, proyectado a
 *   la fecha del evento (RN-13), y tiene que estar activo. Un `precioUnitario` explícito es un
 *   ajuste comercial (RN-03) y manda. Los precios son el base: la modalidad suma su recargo (RN-11).
 * - La línea del salón conserva su precio si no cambian el salón ni la jornada; si cambian, toma
 *   el vigente. `precioSalon` la ajusta a mano.
 * - Los adicionales escritos a mano entran con la descripción y el precio que se cargaron.
 * - Un tercerizado a cotizar sigue así hasta que llega su precio (HU-11).
 * - La marca de factura (RN-01) no cambia: desde HU-53 todo presupuesto nuevo nace con factura y
 *   uno anterior conserva la suya.
 * - HU-54: si cambia la fecha del evento, en cualquier estado (también Confirmado), lo que no trae
 *   `precioUnitario` toma el precio de la fecha nueva (RN-13) en vez del congelado. La pantalla ya
 *   manda los precios recalculados; esto lo sostiene para cualquier pedido. Sin cambio de fecha no
 *   hay recálculo: no hay botón «Recalcular» (reunión 05/11/2026).
 * - El total suma todas las líneas, tercerizados incluidos.
 * - Queda Estimado y la vigencia vuelve a contar 10 días desde ahora (decisión del PO,
 *   05/10/2026), también si estaba Expirado. La fecha de emisión pasa a ser la del recálculo
 *   (Franco, 03/11/2026, HU-27): es el presupuesto que se le vuelve a mandar al cliente.
 * - Una consulta social puede seguir sin salón (no hay línea del salón). Si no queda ninguna línea,
 *   el presupuesto sigue sin armar y sin vencimiento: los 10 días arrancan cuando el personal carga
 *   la primera (decisión del PO, 07/10/2026).
 * - Un Confirmado sigue Confirmado, pero la vigencia también vuelve a contar 10 días: cada
 *   modificación la reinicia (RN-08; Franco, 03/11/2026, HU-27). No lo puede vencer: el control
 *   de vigencia solo pasa a Expirado los Estimado. Necesita salón, se le corre el horario si cambia la fecha (ver `reubicarHorario`) y su evento queda
 *   Cobrado si lo pagado cubre el total nuevo, o Reservado si no. Si el total queda por debajo de
 *   lo pagado, se guarda igual y el saldo queda negativo (decisión de Franco, 08/10/2026).
 */
export async function modificarPresupuesto(
  id: number,
  pedido: ModificarPresupuesto,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<ConsultaDetallada> {
  const presupuesto = await buscarOFallar(id, repo);
  // HU-50: un evento de varios días (o que va a pasar a serlo) se modifica día por día, por otro
  // camino. El de un solo día sigue exactamente como antes.
  const dias = diasDeModificacion(pedido);
  // Un pedido con los campos sueltos de un solo día no puede tocar un evento de varios días: se
  // leería como achicarlo a un día y borraría el resto. Para eso está `dias`.
  if (!pedido.dias && esDeVariosDias(presupuesto.evento)) {
    throw ErrorApi.reglaNegocio(
      'Este evento dura varios días: para modificarlo mandá el detalle de cada día (dias)',
    );
  }
  if (dias.length > 1 || esDeVariosDias(presupuesto.evento)) {
    return modificarPorDias(id, presupuesto, pedido, dias, repo);
  }
  const datos = aModificacionDeUnDia(pedido);
  const confirmado = esConfirmadoVigente(presupuesto);
  if (!confirmado) exigirConsultaEnCurso(presupuesto, 'modificar');
  if (confirmado && datos.salones.length === 0) {
    throw ErrorApi.reglaNegocio('Un evento confirmado necesita salón');
  }
  exigirHorarioSiEstaConfirmado([datos], confirmado);
  const tipo = resolverTipo(datos, presupuesto.evento, datos.salones.length > 0);
  // HU-54: con otra fecha, los precios congelados dejan de valer (dominio.md, «Recálculo
  // automático»). `fecha` viaja como YYYY-MM-DD y el evento la guarda a medianoche UTC.
  const cambioFecha = datos.fecha !== presupuesto.evento.fecha.toISOString().slice(0, 10);

  const salonIds = datos.salones.map((s) => s.salonId);
  const encontrados = new Map(
    (salonIds.length > 0 ? await repo.buscarSalonesPorIds(salonIds) : []).map((s) => [s.id, s]),
  );
  for (const id of salonIds) {
    if (!encontrados.has(id)) throw ErrorApi.noEncontrado(`No existe el salón ${id}`);
  }
  await exigirDistribucionesDeSusSalones([datos], encontrados, repo);

  const ids = datos.servicios.map((s) => s.servicioId);
  const catalogo = new Map(
    (ids.length > 0 ? await repo.buscarServiciosPorIds(ids) : []).map((s) => [s.id, s]),
  );

  const proyeccion = await proyeccionHasta(datos.fecha, repo);
  const lineas = lineasDeModificacion(datos, presupuesto.lineas, {
    catalogo,
    salones: encontrados,
    proyeccion,
    cambioFecha,
  });
  const total = sumarLineas(lineas);
  // El horario que se está editando, si viene, manda (19/11/2026): se guarda si el evento ya tenía
  // horario y la hora de cada servicio se controla contra él. Si no viene, el guardado se corre con la
  // fecha, también en una consulta ya agendada: si no, la seña reservaría el salón en la fecha vieja
  // (16/11/2026). Sin horario no hay nada que correr.
  // En una consulta, además, el del pedido se guarda aunque no tuviera horario, como en una de varios
  // días (pruebas manuales, 08/12/2026), y null lo borra (Franco, 10/12/2026).
  const delPedido = horarioDelPedido(datos);
  const borra = borraHorario(datos);
  const horario: { inicio?: Date | null; fin?: Date | null } = borra
    ? SIN_HORARIO
    : delPedido && (presupuesto.evento.inicio || !confirmado)
      ? delPedido
      : reubicarHorario(presupuesto.evento, datos);
  const heredados = await armadosHeredados(presupuesto.evento, salonIds, repo);
  const fechaEmision = new Date();
  // Contra el horario que va a quedar: si cambió la fecha, reubicarHorario ya corrió inicio y fin
  // los mismos días.
  exigirHorasDentroDelEvento(
    lineas,
    borra ? null : (delPedido?.inicio ?? horario.inicio ?? presupuesto.evento.inicio),
    borra ? null : (delPedido?.fin ?? horario.fin ?? presupuesto.evento.fin),
  );

  try {
    await repo.crearEnTransaccion(async (tx) => {
      // Dentro de la transacción, como en los pagos: el acumulado con el que se decide el estado
      // tiene que ser el del momento de escribir.
      let estadoEvento: Prisma.EventoUpdateInput['estado'];
      await bloquearSinCambios(presupuesto, repo, tx);
      if (confirmado) {
        const base = calcularBaseDeCobro({ ...presupuesto, total: new Prisma.Decimal(total) });
        estadoEvento = await estadoSegunLoPagado(
          { eventoId: presupuesto.eventoId, base, confirmado: pedido.excedenteConfirmado },
          repo,
          tx,
        );
      }

      // Los salones que se dejan salen antes de mover el evento: si no, el trigger los lleva a la
      // fecha nueva y chocan con quien los tenga reservados ahí, aunque ya no se usen (RN-12).
      await repo.quitarSalonesDelEvento(presupuesto.eventoId, salonIds, tx);
      await repo.actualizarEvento(
        presupuesto.eventoId,
        {
          fecha: new Date(datos.fecha),
          cantidadPersonas: datos.cantidadPersonas,
          ...tipo,
          tipoJornada: datos.tipoJornada,
          // Sin el campo se mantiene; null la borra.
          horaInicioEstimada: datos.horaInicioEstimada,
          horaFinEstimada: datos.horaFinEstimada,
          ...horario,
          ...(estadoEvento && { estado: estadoEvento }),
        },
        tx,
      );
      await repo.reemplazarSalonesDelEvento(presupuesto.eventoId, salonIds, tx, heredados);
      // La distribución elegida en el editor se guarda también en un evento de un solo día: hasta
      // acá se perdía al guardar y quedaba la que se eligió al agendar (Franco, 10/12/2026).
      const armados = armadosDelPedido(datos.salones);
      const diaId = presupuesto.evento.dias[0]?.id;
      if (armados.size > 0 && diaId !== undefined) {
        await repo.fijarDistribucionesDelDia(presupuesto.eventoId, diaId, armados, tx);
      }
      await repo.reemplazarLineas(id, lineas, tx);
      await repo.actualizarPresupuesto(
        id,
        confirmado
          ? {
              fechaEmision,
              venceEn: calcularVencimiento(fechaEmision),
              total: total.toFixed(2),
            }
          : {
              estado: 'Estimado',
              fechaEmision,
              venceEn: lineas.length > 0 ? calcularVencimiento(fechaEmision) : null,
              total: total.toFixed(2),
              // Con otra fecha los precios ya son los de esa fecha: no queda nada que decidir.
              ...(cambioFecha && sinAvisoDePrecios),
            },
        tx,
      );
    });
  } catch (error) {
    // RN-12: la fecha o el salón nuevos de un evento confirmado pisan a otro reservado.
    if (esViolacionDeSolapamiento(error)) {
      throw ErrorApi.conflicto('El salón ya está reservado en ese horario por otro evento');
    }
    throw error;
  }
  return obtenerConsulta(id, repo);
}

/**
 * HU-50 con RN-09: la franja o el detalle de un evento ya reservado (Reservado o Cobrado), día por día.
 *
 * - El horario de cada día se conserva; si la franja entera se corrió, se corre con ella; y un día
 *   nuevo entra con el horario de su vecino más cercano, movido a su fecha (en un evento reservado un
 *   día no puede nacer sin horario). Después se puede cambiar al agendar.
 * - Todos los choques se controlan antes de escribir y se avisan juntos, cada uno con su día, salón,
 *   evento y horario; un choque en cualquier día impide el cambio entero.
 * - Los salones que un día deja salen antes de mover el día (RN-12), y un salón nuevo hereda el armado
 *   que ya tiene en otro día o el del mismo nombre que usa el evento.
 * - Sigue Confirmado y se vuelve a emitir con la fecha de hoy (RN-08, HU-27); el estado del evento
 *   (Reservado o Cobrado) sale de lo pagado contra el total nuevo. Si el total queda por debajo de lo
 *   pagado, se guarda igual y el saldo queda negativo (decisión de Franco, 08/10/2026).
 */
async function guardarEventoReservadoPorDias(
  datos: {
    id: number;
    presupuesto: PresupuestoDetalladoRepo;
    pedido: ModificarPresupuesto;
    dias: DiaModificado[];
    lineas: (LineaNueva & { fechaDia: string })[];
    total: Prisma.Decimal;
    tipo: ReturnType<typeof resolverTipo>;
    fechaEmision: Date;
  },
  repo: PresupuestosRepositorio,
): Promise<void> {
  const { id, presupuesto, pedido, dias, lineas, total, tipo, fechaEmision } = datos;
  const eventoId = presupuesto.eventoId;
  const actuales = presupuesto.evento.dias;
  const fechaEnMs = (fecha: string) => new Date(fecha).getTime();
  const correspondencia = correspondenciaDeDias(
    actuales.map((dia) => dia.fecha.getTime()),
    dias.map((dia) => fechaEnMs(dia.fecha)),
  );

  // El horario de cada día: el del día del que sale, o el del día más cercano si entra uno nuevo,
  // corrido hasta su fecha. Argentina no tiene horario de verano: correr días es sumar milisegundos.
  const horarios = dias.map((dia, i) => {
    // El que se está editando, si viene (19/11/2026): los choques se controlan contra ese.
    const delPedido = horarioDelPedido(dia);
    if (delPedido) return delPedido;
    const origen = correspondencia.origen[i];
    const referencia =
      origen !== null && origen !== undefined
        ? actuales[origen]!
        : actuales.reduce((mejor, candidato) =>
            Math.abs(candidato.fecha.getTime() - fechaEnMs(dia.fecha)) <
            Math.abs(mejor.fecha.getTime() - fechaEnMs(dia.fecha))
              ? candidato
              : mejor,
          );
    if (!referencia.inicio || !referencia.fin) {
      throw ErrorApi.reglaNegocio(
        'Hay un día del evento sin horario: agendá el horario de cada día antes de modificarlo',
      );
    }
    const corrimiento = fechaEnMs(dia.fecha) - referencia.fecha.getTime();
    return {
      inicio: new Date(referencia.inicio.getTime() + corrimiento),
      fin: new Date(referencia.fin.getTime() + corrimiento),
    };
  });

  // El armado de un salón que entra a un día: cada día puede tenerlo distinto (HU-50), así que se toma el
  // del día MÁS CERCANO que ya usa ese salón (el anterior si empatan) o, si ningún día lo usaba, el que
  // hereda por nombre. Los renglones que ya estaban conservan el suyo: los mantiene el repositorio.
  const armadoMasCercano = (salonId: number, fecha: string): number | null => {
    const objetivo = fechaEnMs(fecha);
    let elegido: { distribucionId: number; distancia: number; fecha: number } | null = null;
    for (const dia of actuales) {
      const distribucionId = dia.salones.find((s) => s.salonId === salonId)?.distribucionId;
      if (distribucionId === undefined || distribucionId === null) continue;
      const distancia = Math.abs(dia.fecha.getTime() - objetivo);
      const antes = elegido !== null && dia.fecha.getTime() < elegido.fecha;
      if (
        elegido === null ||
        distancia < elegido.distancia ||
        (distancia === elegido.distancia && antes)
      ) {
        elegido = { distribucionId, distancia, fecha: dia.fecha.getTime() };
      }
    }
    return elegido?.distribucionId ?? null;
  };
  const salonesQueYaSeUsaban = new Set(
    actuales.flatMap((dia) => dia.salones.map((s) => s.salonId)),
  );
  const salonIds = [...new Set(dias.flatMap((dia) => dia.salones.map((s) => s.salonId)))];
  const heredados = await armadosHeredados(
    presupuesto.evento,
    salonIds.filter((salonId) => !salonesQueYaSeUsaban.has(salonId)),
    repo,
  );
  const distribucionDe = (salonId: number, fecha: string) =>
    armadoMasCercano(salonId, fecha) ?? heredados.get(salonId) ?? null;

  // RN-12: todos los choques, antes de escribir nada.
  const choques = await repo.buscarChoquesPorDia({
    franjas: dias.map((dia, i) => ({
      fecha: dia.fecha,
      salonIds: dia.salones.map((s) => s.salonId),
      inicio: horarios[i]!.inicio,
      fin: horarios[i]!.fin,
    })),
    excluirEventoId: eventoId,
  });
  if (choques.length > 0) {
    const { mensaje, detalles } = avisoDeChoques(choques, dias.length, 'modificar');
    throw ErrorApi.conflicto(mensaje, detalles);
  }

  try {
    await repo.crearEnTransaccion(async (tx) => {
      // Dentro de la transacción, como en los pagos: el acumulado con el que se decide el estado
      // tiene que ser el del momento de escribir.
      await bloquearSinCambios(presupuesto, repo, tx);
      const base = calcularBaseDeCobro({ ...presupuesto, total: new Prisma.Decimal(total) });
      const estadoEvento = await estadoSegunLoPagado(
        { eventoId, base, confirmado: pedido.excedenteConfirmado },
        repo,
        tx,
      );

      await repo.reemplazarDiasYLineas(
        id,
        dias.map((dia, i) => ({
          fecha: new Date(dia.fecha),
          cantidadPersonas: dia.cantidadPersonas,
          tipoJornada: dia.tipoJornada,
          inicio: horarios[i]!.inicio,
          fin: horarios[i]!.fin,
          salones: dia.salones.map((s) => ({
            salonId: s.salonId,
            distribucionId: distribucionDe(s.salonId, dia.fecha),
          })),
        })),
        lineas,
        tx,
      );
      await repo.actualizarEvento(
        eventoId,
        {
          ...tipo,
          // Sin el campo se mantiene; null la borra.
          horaInicioEstimada: pedido.horaInicioEstimada,
          horaFinEstimada: pedido.horaFinEstimada,
          estado: estadoEvento,
        },
        tx,
      );
      await repo.actualizarPresupuesto(
        id,
        { fechaEmision, venceEn: calcularVencimiento(fechaEmision), total: total.toFixed(2) },
        tx,
      );
    });
  } catch (error) {
    // La red de seguridad ante una carrera: la restricción de Postgres atrapa lo que se coló.
    if (esViolacionDeSolapamiento(error)) {
      throw ErrorApi.conflicto('El salón ya está reservado en ese horario por otro evento');
    }
    throw error;
  }
}

/**
 * HU-50: modifica una consulta de varios días, o una de un día que pasa a durar varios. El pedido
 * trae el estado completo de cada día (su fecha, personas, jornada, salones, servicios y
 * adicionales), y cada día se identifica por su fecha: mandar una fecha de más o de menos en un
 * extremo extiende o achica la franja, y un día nuevo entra con lo que trae.
 *
 * - Una consulta en curso (Estimado o Expirado) de un evento EnConsulta, o un evento ya reservado
 *   (RN-09): ese camino es `guardarEventoReservadoPorDias`, que conserva el horario de cada día, avisa de
 *   todos los choques y deja el evento Reservado o Cobrado según lo pagado.
 * - Un solo presupuesto y un solo total: la suma de todos los días.
 * - RN-13: el último día de la franja es la referencia. Si cambia (la franja se extiende o se
 *   corre), lo que no trae precio explícito toma el precio de esa fecha, también en los días que ya
 *   estaban; si solo cambia el primer día, los precios congelados se conservan (HU-54).
 * - Cada servicio se controla contra las personas de SU día (RN-04).
 */
async function modificarPorDias(
  id: number,
  presupuesto: PresupuestoDetalladoRepo,
  pedido: ModificarPresupuesto,
  dias: DiaModificado[],
  repo: PresupuestosRepositorio,
): Promise<ConsultaDetallada> {
  // RN-09: el Responsable de Eventos modifica en todo momento, también un evento ya reservado.
  const confirmado = esConfirmadoVigente(presupuesto);
  if (!confirmado) exigirConsultaEnCurso(presupuesto, 'modificar');
  const haySalonCadaDia = dias.every((dia) => dia.salones.length > 0);
  // Un evento reservado ocupa un salón cada día: ninguno puede quedar «a definir».
  if (confirmado && !haySalonCadaDia) {
    throw ErrorApi.reglaNegocio('Un evento confirmado necesita al menos un salón cada día');
  }
  exigirHorarioSiEstaConfirmado(dias, confirmado);
  const tipo = resolverTipo(pedido, presupuesto.evento, haySalonCadaDia);

  const ultimoDia = dias[dias.length - 1]!;
  const cambioFecha = ultimoDia.fecha !== presupuesto.evento.fechaFin.toISOString().slice(0, 10);

  const salonIds = [...new Set(dias.flatMap((dia) => dia.salones.map((s) => s.salonId)))];
  const salones = new Map(
    (salonIds.length > 0 ? await repo.buscarSalonesPorIds(salonIds) : []).map((s) => [s.id, s]),
  );
  for (const salonId of salonIds) {
    if (!salones.has(salonId)) throw ErrorApi.noEncontrado(`No existe el salón ${salonId}`);
  }
  await exigirDistribucionesDeSusSalones(dias, salones, repo);
  const idsServicios = [...new Set(dias.flatMap((dia) => dia.servicios.map((s) => s.servicioId)))];
  const catalogo = new Map(
    (idsServicios.length > 0 ? await repo.buscarServiciosPorIds(idsServicios) : []).map((s) => [
      s.id,
      s,
    ]),
  );

  const proyeccion = await proyeccionHasta(ultimoDia.fecha, repo);
  const diaPrevioPorFecha = new Map(
    presupuesto.evento.dias.map((dia) => [dia.fecha.toISOString().slice(0, 10), dia]),
  );
  const lineas = dias.flatMap((dia) => {
    const previo = diaPrevioPorFecha.get(dia.fecha);
    const previas = previo ? presupuesto.lineas.filter((linea) => linea.diaId === previo.id) : [];
    return lineasDeModificacion(dia, previas, { catalogo, salones, proyeccion, cambioFecha }).map(
      (linea) => ({ ...linea, fechaDia: dia.fecha }),
    );
  });
  const total = sumarLineas(lineas);
  const fechaEmision = new Date();

  // El horario de cada día (19/11/2026): el que se está editando, si viene, o el que ya tenía el día
  // del que sale. Contra él se controla la hora de cada servicio, día por día.
  const correspondencia = correspondenciaDeDias(
    presupuesto.evento.dias.map((dia) => dia.fecha.getTime()),
    dias.map((dia) => new Date(dia.fecha).getTime()),
  );
  const diaDeOrigen = (i: number) => {
    const origen = correspondencia.origen[i];
    return origen === null || origen === undefined ? undefined : presupuesto.evento.dias[origen];
  };
  dias.forEach((dia, i) => {
    // Un día al que se le borra el horario queda sin él: no hay contra qué controlar.
    const control = horarioDelPedido(dia) ?? (borraHorario(dia) ? null : diaDeOrigen(i));
    exigirHorasDentroDelEvento(
      lineas.filter((linea) => linea.fechaDia === dia.fecha),
      control?.inicio ?? null,
      control?.fin ?? null,
      `del ${textoDelDia(dia.fecha)}`,
    );
  });

  if (confirmado) {
    await guardarEventoReservadoPorDias(
      { id, presupuesto, pedido, dias, lineas, total, tipo, fechaEmision },
      repo,
    );
    return obtenerConsulta(id, repo);
  }

  await repo.crearEnTransaccion(async (tx) => {
    await bloquearSinCambios(presupuesto, repo, tx);
    // Primero los días y las líneas (las líneas de un día que se saca tienen que irse antes que él),
    // después los salones de cada día y por último los datos del evento y del presupuesto.
    const diaIds = await repo.reemplazarDiasYLineas(
      id,
      dias.map((dia) => {
        // El horario editado se guarda siempre, día por día (pruebas manuales, 08/12/2026). Antes un
        // día sin horario lo recibía recién al agendar, y agendar pide todos los días completos: en
        // una consulta de varios días, cambiar la hora de uno no se guardaba. Una consulta no ocupa
        // el salón, así que esto no choca con nadie: el control de solapamiento es al reservar.
        return {
          fecha: new Date(dia.fecha),
          cantidadPersonas: dia.cantidadPersonas,
          tipoJornada: dia.tipoJornada,
          // Null en los dos lo borra (Franco, 10/12/2026); sin los campos se mantiene.
          ...(borraHorario(dia) ? SIN_HORARIO : horarioDelPedido(dia)),
        };
      }),
      lineas,
      tx,
    );
    for (const dia of dias) {
      await repo.reemplazarSalonesDelEvento(
        presupuesto.eventoId,
        dia.salones.map((s) => s.salonId),
        tx,
        new Map(),
        diaIds.get(dia.fecha),
      );
      const distribuciones = armadosDelPedido(dia.salones);
      const diaId = diaIds.get(dia.fecha);
      if (distribuciones.size > 0 && diaId !== undefined) {
        await repo.fijarDistribucionesDelDia(presupuesto.eventoId, diaId, distribuciones, tx);
      }
    }
    await repo.actualizarEvento(
      presupuesto.eventoId,
      {
        ...tipo,
        // Sin el campo se mantiene; null la borra.
        horaInicioEstimada: pedido.horaInicioEstimada,
        horaFinEstimada: pedido.horaFinEstimada,
      },
      tx,
    );
    await repo.actualizarPresupuesto(
      id,
      {
        estado: 'Estimado',
        fechaEmision,
        venceEn: lineas.length > 0 ? calcularVencimiento(fechaEmision) : null,
        total: total.toFixed(2),
        // Con otro último día los precios ya son los de esa fecha: no queda nada que decidir.
        ...(cambioFecha && sinAvisoDePrecios),
      },
      tx,
    );
  });
  return obtenerConsulta(id, repo);
}

/**
 * Saca del listado de consultas un presupuesto Cancelado (el tacho del listado, decisión de Franco,
 * 16/10/2026). No borra nada: HU-22 pide que el cancelado se conserve, así que sigue en su detalle,
 * en el evento, en el historial del cliente y en la cuenta de pagos. Solo se ocultan los Cancelados:
 * los que siguen en gestión tienen que verse. Ocultar uno ya oculto no cambia nada.
 */
export async function ocultarPresupuesto(
  id: number,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<void> {
  const presupuesto = await buscarOFallar(id, repo);
  if (presupuesto.estado !== 'Cancelado') {
    throw ErrorApi.conflicto(
      `Solo se puede sacar del listado un presupuesto Cancelado (este está ${presupuesto.estado})`,
    );
  }
  if (presupuesto.ocultoEn) return;
  await repo.actualizarPresupuesto(id, { ocultoEn: new Date() });
}

// Tildar conserva la fecha si ya estaba marcado: es el registro de cuándo se hizo por primera vez.
function fechaDeSeguimiento(marcar: boolean | undefined, actual: Date | null) {
  if (marcar === undefined) return undefined;
  return marcar ? (actual ?? new Date()) : null;
}

/**
 * Seguimiento de la consulta con el cliente: el aviso de recepción por WhatsApp (se tilda solo al
 * tocar el botón o a mano) y el envío formal del presupuesto en PDF (al descargarlo o a mano). Es
 * un registro del Responsable de Eventos: se puede tildar y destildar en cualquier estado. Sin
 * aviso, la consulta se lista como «Nuevo».
 */
export async function registrarSeguimiento(
  id: number,
  cambios: SeguimientoConsulta,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<ConsultaDetallada> {
  const presupuesto = await buscarOFallar(id, repo);
  // Volver a mandar el PDF después de un recálculo (al descargarlo o con «Ya lo reenvié») borra la
  // marca y el envío pasa a ser el de ahora; destildar el envío también la borra.
  const reenvio = cambios.envioFormal === true && presupuesto.cambioTrasEnvioEn !== null;
  await repo.actualizarPresupuesto(id, {
    avisoRecepcionEn: fechaDeSeguimiento(cambios.avisoRecepcion, presupuesto.avisoRecepcionEn),
    envioFormalEn: reenvio
      ? new Date()
      : fechaDeSeguimiento(cambios.envioFormal, presupuesto.envioFormalEn),
    ...(cambios.envioFormal !== undefined && { cambioTrasEnvioEn: null }),
  });
  return obtenerConsulta(id, repo);
}

// Un Estimado o Expirado cuyo evento ya está Reservado o Cobrado: quedó de cuando un evento podía
// tener más de un presupuesto, y el evento ya tiene el suyo Confirmado. No se recalcula, solo se
// da de baja.
export function esPresupuestoSobrante(presupuesto: {
  estado: string;
  evento: { estado: string };
}): boolean {
  return (
    (presupuesto.estado === 'Estimado' || presupuesto.estado === 'Expirado') &&
    (presupuesto.evento.estado === 'Reservado' || presupuesto.evento.estado === 'Cobrado')
  );
}

/**
 * HU-12: dar de baja una consulta la pasa a Cancelado (RN-08: solo se da de baja a mano). El
 * evento también se cancela: cada evento tiene un solo presupuesto (decisión del PO, 06/10/2026).
 * Un presupuesto sobrante (ver `esPresupuestoSobrante`) se da de baja solo: su evento sigue con el
 * presupuesto Confirmado y no se toca.
 */
export async function darDeBajaPresupuesto(
  id: number,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<ConsultaDetallada> {
  const presupuesto = await buscarOFallar(id, repo);
  if (esPresupuestoSobrante(presupuesto)) {
    await repo.actualizarPresupuesto(id, { estado: 'Cancelado' });
    return obtenerConsulta(id, repo);
  }
  exigirConsultaEnCurso(presupuesto, 'dar de baja');

  await repo.crearEnTransaccion(async (tx) => {
    // Primero el evento, igual que los pagos. Si mientras tanto una seña lo reservó, no se da de baja.
    await bloquearSinCambios(presupuesto, repo, tx);
    await repo.actualizarPresupuesto(id, { estado: 'Cancelado' }, tx);
    await repo.actualizarEvento(presupuesto.eventoId, { estado: 'Cancelado' }, tx);
  });
  return obtenerConsulta(id, repo);
}

/**
 * HU-24: una consulta nueva para el mismo cliente con la configuración de un evento anterior, para
 * no volver a cargarla cuando un cliente recurrente repite su evento.
 *
 * - El original puede estar en cualquier estado (también Cancelado: el cliente que canceló y
 *   vuelve) y no se modifica.
 * - Se copia lo que se reutiliza: el tipo de evento, los salones con su distribución, los
 *   servicios con su modalidad y los adicionales escritos a mano con su precio. Lo propio de cada
 *   cliente no viaja (equipo, 17/10/2026): la fecha, las personas y la jornada vienen en el pedido,
 *   la cantidad de cada línea vuelve al valor por defecto (las personas nuevas si se cobra por
 *   persona, 1 si no) y las horas quedan vacías. Tampoco se copian los pagos, el estado, la
 *   solicitud ni las notas de la comanda.
 * - La fecha es obligatoria y futura, contra el día de hoy en Córdoba (ADR 0010). Como cualquier
 *   consulta, nace sin horario, con una hora de inicio aproximada si viene; el horario exacto se
 *   carga al agendar (ADR 0007).
 * - Los precios son los vigentes del catálogo proyectados a la fecha nueva (RN-13), no los
 *   congelados del original: un ajuste comercial (RN-03) no se arrastra. Un servicio que ya no
 *   está activo no se copia y se informa; un tercerizado a cotizar se copia sin importe.
 * - El presupuesto nace Estimado, con 10 días de vigencia (RN-08). Si no queda ninguna línea (una
 *   consulta social sin armar) nace sin armar y sin vencimiento, como la consulta social.
 * - Una consulta no bloquea el salón (RN-12): si ese día algún salón ya tiene un evento reservado,
 *   la consulta se crea igual y se informa el conflicto.
 */
export async function reutilizarConfiguracion(
  eventoId: number,
  datos: ReutilizarEvento,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<EventoReutilizado> {
  const original = await repo.buscarEventoParaReutilizar(eventoId);
  if (!original) throw ErrorApi.noEncontrado(`No existe el evento ${eventoId}`);
  // HU-50: un evento de varios días se repite con la misma franja y lo de cada día.
  if (esDeVariosDias(original)) return reutilizarVariosDias(original, datos, repo);
  if (datos.cantidadPersonas === undefined || datos.tipoJornada === undefined) {
    throw new ErrorApi(400, CODIGOS_ERROR.VALIDACION, 'Los datos enviados no son válidos', [
      ...(datos.cantidadPersonas === undefined
        ? [{ campo: 'cantidadPersonas', mensaje: 'Ingresá la cantidad de personas' }]
        : []),
      ...(datos.tipoJornada === undefined
        ? [{ campo: 'tipoJornada', mensaje: 'Elegí la jornada' }]
        : []),
    ]);
  }

  if (datos.fecha <= hoyEnZonaEventos()) {
    throw new ErrorApi(400, CODIGOS_ERROR.VALIDACION, 'Los datos enviados no son válidos', [
      { campo: 'fecha', mensaje: 'La fecha del evento nuevo tiene que ser futura' },
    ]);
  }

  // El presupuesto del evento: el último que no se dio de baja, o el último si todos se cancelaron
  // (un evento cancelado tiene su presupuesto cancelado y es justo el que se quiere reutilizar).
  const presupuestos = [...original.presupuestos].reverse();
  const origen = presupuestos.find((p) => p.estado !== 'Cancelado') ?? presupuestos[0];
  const lineasOriginales = origen?.lineas ?? [];

  const jornada = datos.tipoJornada;
  const personas = datos.cantidadPersonas;
  const proyeccion = await proyeccionHasta(datos.fecha, repo);

  const lineasSalones = original.salones.map(({ salon }) =>
    lineaDeSalon(salon, jornada, precioProyectado(precioDeSalon(salon, jornada), proyeccion)),
  );

  const serviciosOmitidos: EventoReutilizado['serviciosOmitidos'] = [];
  const lineasServicios: LineaCalculada[] = [];
  const adicionales: LineaCalculada[] = [];
  for (const linea of lineasOriginales) {
    if (linea.salonId !== null) continue;
    if (linea.servicio === null) {
      // HU-51: el servicio propio se copia con su observación.
      adicionales.push({
        ...calcularLinea(null, linea.descripcion, 1, linea.precioUnitario),
        observacion: linea.observacion,
      });
      continue;
    }
    const { servicio } = linea;
    if (!servicio.activo) {
      if (!serviciosOmitidos.some((omitido) => omitido.id === servicio.id)) {
        serviciosOmitidos.push({ id: servicio.id, nombre: servicio.nombre });
      }
      continue;
    }
    lineasServicios.push(
      lineaDeServicio(
        servicio,
        servicio.porPersona ? personas : 1,
        precioVigenteDeServicio(servicio, proyeccion),
        // Si el servicio dejó de admitir modalidad, el recargo ya no corresponde.
        servicio.admiteModalidad ? linea.modalidad : 'Normal',
        null,
      ),
    );
  }

  const lineas = [...lineasSalones, ...lineasServicios, ...adicionales];
  const total = sumarLineas(lineas);
  const salonIds = original.salones.map((s) => s.salonId);
  // Una distribución dada de baja (HU-25 del Sprint 4) no se copia: el evento nuevo la elegiría de
  // nuevo. Ese salón queda sin armado, para elegirlo al agendar.
  const distribuciones = new Map(
    original.salones.flatMap((s) =>
      s.distribucionId === null || !s.distribucion?.activo
        ? []
        : [[s.salonId, s.distribucionId] as const],
    ),
  );
  const fecha = new Date(datos.fecha);
  const salonesEnConflicto =
    salonIds.length > 0 ? await repo.buscarSalonesReservadosEseDia(salonIds, fecha) : [];

  const fechaEmision = new Date();
  const creado = await repo.crearEnTransaccion(async (tx) => {
    const evento = await repo.crearEvento(
      {
        clienteId: original.clienteId,
        fecha,
        cantidadPersonas: personas,
        tipo: original.tipo,
        tipoSocial: original.tipoSocial,
        tipoSocialDetalle: original.tipoSocialDetalle,
        tipoJornada: jornada,
        horaInicioEstimada: datos.horaInicioEstimada ?? null,
      },
      tx,
    );
    await repo.reemplazarSalonesDelEvento(evento.id, salonIds, tx, distribuciones);
    return repo.crearPresupuestoConLineas(
      {
        eventoId: evento.id,
        fechaEmision,
        venceEn: lineas.length > 0 ? calcularVencimiento(fechaEmision) : null,
        total: total.toFixed(2),
        lineas,
      },
      tx,
    );
  });

  return {
    consulta: await obtenerConsulta(creado.id, repo),
    serviciosOmitidos,
    salonesEnConflicto,
  };
}

type OriginalParaReutilizar = NonNullable<
  Awaited<ReturnType<PresupuestosRepositorio['buscarEventoParaReutilizar']>>
>;

/**
 * HU-50: repetir un evento de varios días. La consulta nueva dura los mismos días seguidos que el
 * original y cada uno conserva lo suyo: personas, jornada, salones con su armado, servicios (por persona
 * para las de SU día) y adicionales. El cliente elige solo el día de inicio; los precios son los
 * vigentes proyectados al ÚLTIMO día de la franja nueva (RN-13). El aviso de conflicto de salón se
 * mira día por día: la consulta no bloquea el salón (RN-12).
 */
async function reutilizarVariosDias(
  original: OriginalParaReutilizar,
  datos: ReutilizarEvento,
  repo: PresupuestosRepositorio,
): Promise<EventoReutilizado> {
  if (datos.fecha <= hoyEnZonaEventos()) {
    throw new ErrorApi(400, CODIGOS_ERROR.VALIDACION, 'Los datos enviados no son válidos', [
      { campo: 'fecha', mensaje: 'La fecha del evento nuevo tiene que ser futura' },
    ]);
  }
  const fechas = fechasDeLaFranja(datos.fecha, sumarDias(datos.fecha, original.dias.length - 1)!);
  const proyeccion = await proyeccionHasta(fechas[fechas.length - 1]!, repo);

  // El presupuesto del evento: el último que no se dio de baja, o el último si todos se cancelaron.
  const presupuestos = [...original.presupuestos].reverse();
  const origen = presupuestos.find((p) => p.estado !== 'Cancelado') ?? presupuestos[0];
  const lineasOriginales = origen?.lineas ?? [];

  const serviciosOmitidos: EventoReutilizado['serviciosOmitidos'] = [];
  const dias = original.dias.map((dia, i) => {
    const jornada = dia.tipoJornada ?? 'completa';
    const personas = dia.cantidadPersonas;
    const lineas: LineaCalculada[] = dia.salones.map(({ salon }) =>
      lineaDeSalon(salon, jornada, precioProyectado(precioDeSalon(salon, jornada), proyeccion)),
    );
    for (const linea of lineasOriginales.filter((l) => l.diaId === dia.id)) {
      if (linea.salonId !== null) continue;
      if (linea.servicio === null) {
        lineas.push({
          ...calcularLinea(null, linea.descripcion, 1, linea.precioUnitario),
          observacion: linea.observacion,
        });
        continue;
      }
      const { servicio } = linea;
      if (!servicio.activo) {
        if (!serviciosOmitidos.some((omitido) => omitido.id === servicio.id)) {
          serviciosOmitidos.push({ id: servicio.id, nombre: servicio.nombre });
        }
        continue;
      }
      lineas.push(
        lineaDeServicio(
          servicio,
          servicio.porPersona ? personas : 1,
          precioVigenteDeServicio(servicio, proyeccion),
          // Si el servicio dejó de admitir modalidad, el recargo ya no corresponde.
          servicio.admiteModalidad ? linea.modalidad : 'Normal',
          null,
        ),
      );
    }
    return {
      fecha: fechas[i]!,
      personas,
      jornada,
      salonIds: dia.salones.map((s) => s.salonId),
      // Una distribución dada de baja no se copia: el evento nuevo la elegiría de nuevo.
      distribuciones: new Map(
        dia.salones.flatMap((s) =>
          s.distribucionId === null || !s.distribucion?.activo
            ? []
            : [[s.salonId, s.distribucionId] as const],
        ),
      ),
      lineas,
    };
  });

  const total = sumarLineas(dias.flatMap((dia) => dia.lineas));
  // El aviso de conflicto: los salones que cada día ya tienen reservados (el evento nuevo todavía no
  // existe, así que no se excluye ninguno).
  const ocupados = await repo.buscarSalonesOcupadosPorDia({
    eventoId: 0,
    dias: dias.map((dia) => ({ fecha: dia.fecha, salonIds: dia.salonIds })),
  });
  const salonesEnConflicto = [...new Map(ocupados.map((o) => [o.salon.id, o.salon])).values()];

  const fechaEmision = new Date();
  const hayLineas = dias.some((dia) => dia.lineas.length > 0);
  const creado = await repo.crearEnTransaccion(async (tx) => {
    const [primero] = dias;
    const evento = await repo.crearEvento(
      {
        clienteId: original.clienteId,
        fecha: new Date(primero!.fecha),
        cantidadPersonas: primero!.personas,
        tipo: original.tipo,
        tipoSocial: original.tipoSocial,
        tipoSocialDetalle: original.tipoSocialDetalle,
        tipoJornada: primero!.jornada,
        horaInicioEstimada: datos.horaInicioEstimada ?? null,
      },
      tx,
    );
    const todosLosDias = await repo.crearDiasDelEvento(
      evento.id,
      dias.slice(1).map((dia) => ({
        fecha: new Date(dia.fecha),
        cantidadPersonas: dia.personas,
        tipoJornada: dia.jornada,
      })),
      tx,
    );
    const diaIdPorFecha = new Map(
      todosLosDias.map((dia) => [dia.fecha.toISOString().slice(0, 10), dia.id]),
    );
    const lineas: LineaNueva[] = [];
    const salonesDeLosDias: {
      diaId: number;
      salonIds: number[];
      distribuciones: Map<number, number>;
    }[] = [];
    for (const dia of dias) {
      const diaId = diaIdPorFecha.get(dia.fecha)!;
      salonesDeLosDias.push({ diaId, salonIds: dia.salonIds, distribuciones: dia.distribuciones });
      lineas.push(...dia.lineas.map((linea) => ({ ...linea, diaId })));
    }
    await repo.crearSalonesDeLosDias(evento.id, salonesDeLosDias, tx);
    return repo.crearPresupuestoConLineas(
      {
        eventoId: evento.id,
        fechaEmision,
        venceEn: hayLineas ? calcularVencimiento(fechaEmision) : null,
        total: total.toFixed(2),
        lineas,
      },
      tx,
    );
  });

  return {
    consulta: await obtenerConsulta(creado.id, repo),
    serviciosOmitidos,
    salonesEnConflicto,
  };
}

// Una línea guardada, con lo que hace falta para recalcularla: su servicio y su salón del catálogo.
type LineaParaRecalcular = {
  servicioId: number | null;
  salonId: number | null;
  descripcion: string;
  cantidad: number;
  modalidad: ModalidadServicio;
  precioBase: Prisma.Decimal | null;
  precioUnitario: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  aCotizar: boolean;
  horaEstimada: string | null;
  // HU-51: la observación de un servicio propio, que el recálculo conserva.
  observacion?: string | null;
  // HU-50: el día al que pertenece la línea; el recálculo no la cambia de día.
  diaId?: number;
  servicio: {
    id: number;
    nombre: string;
    precio: Prisma.Decimal | null;
    tercerizado: boolean;
    porcentajeIncremento?: Prisma.Decimal | null;
  } | null;
  salon: {
    id: number;
    nombre: string;
    precioJornadaCompleta: Prisma.Decimal;
    precioMediaJornada: Prisma.Decimal;
  } | null;
};

/**
 * HU-54: las líneas de un presupuesto con los precios del catálogo proyectados (RN-13) con un
 * porcentaje y una cantidad de meses. Función pura: no lee la base.
 *
 * - El salón toma el precio de su jornada, proyectado.
 * - Un servicio del catálogo toma su precio base proyectado y conserva la modalidad (el recargo se
 *   vuelve a aplicar, RN-11), la cantidad, la hora y la descripción.
 * - No cambian los tercerizados (no reciben incremento, RN-10), las líneas a cotizar ni los
 *   adicionales escritos a mano.
 *
 * Un precio ajustado a mano en una línea del catálogo (RN-03) se pisa con el del catálogo: el modelo
 * no distingue un precio ajustado de uno tomado del catálogo.
 */
export function recalcularLineas(
  lineas: LineaParaRecalcular[],
  proyeccion: Proyeccion,
): { lineas: LineaCalculada[]; total: Prisma.Decimal } {
  const calculadas = lineas.map((linea): LineaCalculada => {
    if (linea.salon) {
      const jornada = jornadaDeLineaSalon(linea.descripcion);
      return lineaDeSalon(
        linea.salon,
        jornada,
        precioProyectado(precioDeSalon(linea.salon, jornada), proyeccion),
      );
    }
    const servicio = linea.servicio;
    if (servicio && !linea.aCotizar && !servicio.tercerizado && servicio.precio !== null) {
      return lineaDeServicio(
        servicio,
        linea.cantidad,
        // HU-34: con su porcentaje propio, si tiene.
        precioVigenteDeServicio(servicio, proyeccion),
        linea.modalidad,
        linea.horaEstimada,
        linea.descripcion,
      );
    }
    return {
      servicioId: linea.servicioId,
      salonId: linea.salonId,
      descripcion: linea.descripcion,
      cantidad: linea.cantidad,
      modalidad: linea.modalidad,
      precioBase: linea.precioBase === null ? null : linea.precioBase.toFixed(2),
      precioUnitario: linea.precioUnitario.toFixed(2),
      subtotal: linea.subtotal.toFixed(2),
      aCotizar: linea.aCotizar,
      horaEstimada: linea.horaEstimada,
      observacion: linea.observacion ?? null,
    };
  });
  // Cada línea sigue en su día.
  const nuevas = calculadas.map((nueva, i) => {
    const diaId = lineas[i]!.diaId;
    return diaId === undefined ? nueva : { ...nueva, diaId };
  });
  return { lineas: nuevas, total: sumarLineas(nuevas) };
}

// Qué cambios del catálogo recalculan los Estimado de eventos EnConsulta (HU-54 con HU-34; Franco,
// 01/12/2026): en un servicio, el precio de lista, el porcentaje propio o pasar a tercerizado o
// dejar de serlo; en un salón, el precio de cualquiera de sus jornadas. Los demás datos (nombre,
// foto, categoría) no tocan el precio de ningún presupuesto.
type DecimalONull = Prisma.Decimal | null;
const comoTexto = (valor: DecimalONull) => valor?.toFixed(2) ?? null;

export function cambioDeServicioRecalcula(
  anterior: { precio: DecimalONull; porcentajeIncremento: DecimalONull; tercerizado: boolean },
  nuevo: { precio: DecimalONull; porcentajeIncremento: DecimalONull; tercerizado: boolean },
): boolean {
  return (
    comoTexto(anterior.precio) !== comoTexto(nuevo.precio) ||
    comoTexto(anterior.porcentajeIncremento) !== comoTexto(nuevo.porcentajeIncremento) ||
    anterior.tercerizado !== nuevo.tercerizado
  );
}

export function cambioDeSalonRecalcula(
  anterior: { precioJornadaCompleta: Prisma.Decimal; precioMediaJornada: Prisma.Decimal },
  nuevo: { precioJornadaCompleta: Prisma.Decimal; precioMediaJornada: Prisma.Decimal },
): boolean {
  return (
    !anterior.precioJornadaCompleta.equals(nuevo.precioJornadaCompleta) ||
    !anterior.precioMediaJornada.equals(nuevo.precioMediaJornada)
  );
}

type PresupuestoParaRecalcular = NonNullable<
  Awaited<ReturnType<PresupuestosRepositorio['buscarParaRecalcular']>>
>;

// La firma de las líneas de un presupuesto: lo que hace a su precio, día por día (Franco,
// 10/12/2026). Dice si un recálculo cambiaría algo y reconoce el que el Responsable de Eventos ya
// descartó. Es un sha-256 para que entre en una columna corta.
export function firmaDeLineas(
  lineas: readonly {
    diaId?: number;
    descripcion: string;
    cantidad: number;
    modalidad: string;
    precioUnitario: Prisma.Decimal | string;
    subtotal: Prisma.Decimal | string;
  }[],
): string {
  const texto = JSON.stringify(
    lineas.map((linea) => [
      linea.diaId ?? null,
      linea.descripcion,
      linea.cantidad,
      linea.modalidad,
      new Prisma.Decimal(linea.precioUnitario).toFixed(2),
      new Prisma.Decimal(linea.subtotal).toFixed(2),
    ]),
  );
  return createHash('sha256').update(texto).digest('hex');
}

// El presupuesto con los precios de hoy (HU-54): proyectados a su último día, que es la referencia
// de RN-13 (HU-50), con el porcentaje de cada tramo y el propio de cada servicio (HU-34).
function recalculoDe(presupuesto: PresupuestoParaRecalcular, tramos: readonly TramoDeIncremento[]) {
  const proyeccion = proyeccionCon(
    tramos,
    (presupuesto.evento.fechaFin ?? presupuesto.evento.fecha).toISOString().slice(0, 10),
  );
  const { lineas, total } = recalcularLineas(presupuesto.lineas, proyeccion);
  const firma = firmaDeLineas(lineas);
  return { lineas, total, firma, cambia: firma !== firmaDeLineas(presupuesto.lineas) };
}

// Al cambiar la fecha la consulta toma los precios de la fecha nueva (HU-54): el aviso de precios
// anteriores y el recálculo descartado dejan de tener sentido.
const sinAvisoDePrecios = { preciosDesactualizadosEn: null, recalculoDescartado: null } as const;

// Con la seña los precios no cambian (RN-06): el aviso es solo de un Estimado de un evento EnConsulta.
const admiteRecalculo = (presupuesto: { estado: string; evento: { estado: string } }) =>
  presupuesto.estado === 'Estimado' && presupuesto.evento.estado === 'EnConsulta';

/**
 * Franco, 10/12/2026 (reemplaza al recálculo automático de HU-54): al cambiar el precio de un servicio
 * o de un salón, los tramos o el porcentaje propio, o con el aumento mensual, los presupuestos ya
 * no se recalculan solos. Se marcan los `Estimado` de eventos `EnConsulta` cuyos precios cambiarían,
 * para que el Responsable de Eventos los recalcule o mantenga los anteriores según el cliente. Los
 * `Confirmado` (con seña) y los `Expirado` no se tocan.
 *
 * - Con `afectados` (el servicio o el salón que cambió) solo se miran los presupuestos que lo usan:
 *   uno con un precio ajustado a mano (RN-03) no se marca por el cambio de otro servicio.
 * - No se vuelve a marcar uno cuyo recálculo es el mismo que el Responsable de Eventos ya descartó.
 * - Se desmarca el que volvió a coincidir con el catálogo (un precio que vuelve al de antes).
 *
 * No escribe líneas ni totales: corre dentro de la transacción del cambio (`tx`) y devuelve cuántos
 * presupuestos marcó.
 */
export async function marcarPreciosDesactualizados(
  tramos: readonly TramoDeIncremento[],
  tx: Prisma.TransactionClient,
  afectados: { servicioId?: number; salonId?: number } = {},
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<number> {
  const presupuestos = (await repo.listarEstimadosParaRecalcular(tx)).filter((presupuesto) =>
    presupuesto.lineas.some(
      (linea) =>
        (afectados.servicioId === undefined || linea.servicioId === afectados.servicioId) &&
        (afectados.salonId === undefined || linea.salonId === afectados.salonId),
    ),
  );
  const marcar: number[] = [];
  const desmarcar: number[] = [];
  for (const presupuesto of presupuestos) {
    const recalculo = recalculoDe(presupuesto, tramos);
    if (!recalculo.cambia) desmarcar.push(presupuesto.id);
    else if (recalculo.firma !== presupuesto.recalculoDescartado) marcar.push(presupuesto.id);
  }
  await repo.marcarPreciosDesactualizados({ marcar, desmarcar }, tx);
  return marcar.length;
}

// El comparativo de la consulta (Franco, 10/12/2026): el total de ahora, el de hoy y cada línea que
// cambiaría. recalcularLineas devuelve una línea por cada una del presupuesto, en el mismo orden.
function comparativoDePrecios(
  presupuesto: PresupuestoParaRecalcular,
  recalculo: ReturnType<typeof recalculoDe>,
): NonNullable<ConsultaDetallada['preciosDesactualizados']> {
  return {
    desde: presupuesto.preciosDesactualizadosEn!.toISOString(),
    totalActual: presupuesto.total.toFixed(2),
    totalNuevo: recalculo.total.toFixed(2),
    lineas: presupuesto.lineas.flatMap((anterior, i) => {
      const nueva = recalculo.lineas[i]!;
      const precioAnterior = anterior.precioUnitario.toFixed(2);
      const subtotalAnterior = anterior.subtotal.toFixed(2);
      if (precioAnterior === nueva.precioUnitario && subtotalAnterior === nueva.subtotal) return [];
      return [
        {
          diaId: anterior.diaId,
          descripcion: anterior.descripcion,
          cantidad: anterior.cantidad,
          precioAnterior,
          precioNuevo: nueva.precioUnitario,
          subtotalAnterior,
          subtotalNuevo: nueva.subtotal,
        },
      ];
    }),
  };
}

// El aviso de la consulta, o null si no hay nada que decidir: sin marca, con seña, o porque los
// precios ya coinciden con los de hoy.
async function preciosDesactualizadosDe(
  id: number,
  repo: PresupuestosRepositorio,
): Promise<ConsultaDetallada['preciosDesactualizados']> {
  const presupuesto = await repo.buscarParaRecalcular(id);
  if (!presupuesto?.preciosDesactualizadosEn || !admiteRecalculo(presupuesto)) return null;
  const recalculo = recalculoDe(presupuesto, await repo.obtenerTramosIncremento());
  return recalculo.cambia ? comparativoDePrecios(presupuesto, recalculo) : null;
}

/**
 * Lo que decide el Responsable de Eventos con un presupuesto que quedó con los precios anteriores
 * (Franco, 10/12/2026). Depende del cambio y del cliente si aplica el aumento:
 *
 * - `recalcular`: toma los precios de hoy, igual que el recálculo de HU-54 (un precio ajustado a mano
 *   en una línea del catálogo vuelve al del catálogo). Es una modificación: reinicia la vigencia de
 *   10 días (RN-08). Si el PDF ya se había mandado y el total cambió, la consulta pide reenviarlo.
 * - `mantener`: conserva los precios y saca el aviso. Ese mismo recálculo no lo vuelve a marcar; un
 *   cambio distinto del catálogo, sí.
 *
 * Solo en un Estimado de un evento EnConsulta: con la seña los precios ya no cambian.
 */
export async function decidirPrecios(
  id: number,
  decision: DecisionDePrecios,
  repo: PresupuestosRepositorio = presupuestosRepositorioReal,
): Promise<ConsultaDetallada> {
  const presupuesto = await repo.buscarParaRecalcular(id);
  if (!presupuesto) throw ErrorApi.noEncontrado(`No existe el presupuesto ${id}`);
  if (!admiteRecalculo(presupuesto)) {
    throw ErrorApi.reglaNegocio(
      'Solo se recalculan los presupuestos en consulta: con la seña los precios ya no cambian',
    );
  }
  const recalculo = recalculoDe(presupuesto, await repo.obtenerTramosIncremento());
  await repo.crearEnTransaccion(async (tx) => {
    const actual = await repo.bloquearEvento(presupuesto.eventoId, tx);
    if (actual.estado !== 'EnConsulta') {
      throw ErrorApi.conflicto('El evento cambió: con la seña los precios ya no cambian');
    }
    if (decision.accion === 'mantener' || !recalculo.cambia) {
      await repo.actualizarPresupuesto(
        id,
        {
          preciosDesactualizadosEn: null,
          ...(recalculo.cambia && { recalculoDescartado: recalculo.firma }),
        },
        tx,
      );
      return;
    }
    const fechaEmision = new Date();
    await repo.reemplazarLineas(id, recalculo.lineas, tx);
    await repo.actualizarPresupuesto(
      id,
      {
        total: recalculo.total.toFixed(2),
        fechaEmision,
        venceEn: calcularVencimiento(fechaEmision),
        preciosDesactualizadosEn: null,
        recalculoDescartado: null,
        // El cliente tiene el PDF con el total anterior (Franco, 01/12/2026).
        ...(presupuesto.envioFormalEn &&
          !presupuesto.total.equals(recalculo.total) && { cambioTrasEnvioEn: fechaEmision }),
      },
      tx,
    );
  });
  return obtenerConsulta(id, repo);
}
