import type {
  CrearMedioPago,
  CrearPago,
  FiltrosMediosPago,
  ModificarMedioPago,
} from '@confluens/shared';
import { PORCENTAJE_SENA } from '@confluens/shared';

import { Prisma } from '../../generated/prisma/client.js';
import {
  alcanza,
  calcularBaseDeCobro,
  calcularExcedente,
  PORCENTAJE_TOTAL,
  type PresupuestoDeBase,
} from '../../lib/base-de-cobro.js';
import { ErrorApi } from '../../lib/errores.js';
import { avisoDeChoques, textoDelDia } from '../../lib/aviso-de-choques.js';
import { esDeVariosDias } from '../../lib/evento-de-varios-dias.js';
import {
  comoConflictoSiYaExiste,
  esViolacionDeSolapamiento,
  mensajeDeSolapamiento,
} from '../../lib/prisma-errores.js';
import * as pagosRepositorioReal from './pagos.repositorio.js';
import type { PagosRepositorio } from './pagos.repositorio.js';

const MENSAJE_CAMBIO =
  'El evento cambió mientras se registraba el pago. Revisá la cuenta y volvé a intentar';
const CIEN = new Prisma.Decimal(100);

/**
 * El saldo del evento. `pagado` es la suma de los pagos vigentes, sin los anulados (HU-35).
 * `senaRegistrada` dice si el evento ya se reservó (tiene `senaRegistradaEn`): en ese caso la seña
 * cuenta como alcanzada aunque después haya subido el total (RN-09) o se haya anulado un pago.
 * `cubreSena`, en cambio, mira lo pagado hoy: es el aviso de que una anulación dejó lo pagado por
 * debajo de la seña.
 */
function armarSaldo(
  base: Prisma.Decimal,
  pagado: Prisma.Decimal,
  incluyeIva: boolean,
  senaRegistrada: boolean,
  apartado: Prisma.Decimal | null | undefined,
) {
  // HU-52: el excedente no cuenta para la seña ni para el saldo, que así nunca queda negativo.
  const excedente = calcularExcedente(pagado, apartado, base);
  const aplicado = pagado.minus(excedente);
  return {
    baseDeCobro: base.toFixed(2),
    incluyeIva,
    pagado: pagado.toFixed(2),
    excedente: excedente.toFixed(2),
    saldo: base.minus(aplicado).toFixed(2),
    // Único valor de presentación del conjunto, así que acá sí se pasa a number.
    porcentajeAbonado: base.isZero()
      ? 0
      : Number(aplicado.times(CIEN).dividedBy(base).toDecimalPlaces(2)),
    // Para arriba al centavo: con IVA el 20% casi nunca es exacto y nadie entrega medio centavo.
    montoSena: base
      .times(PORCENTAJE_SENA)
      .dividedBy(CIEN)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_UP)
      .toFixed(2),
    senaAlcanzada: senaRegistrada || (!base.isZero() && alcanza(aplicado, base, PORCENTAJE_SENA)),
    cubreSena: !base.isZero() && alcanza(aplicado, base, PORCENTAJE_SENA),
  };
}

/**
 * El presupuesto contra el que se cobra. Un evento puede acumular varios (dominio.md:55), pero solo
 * uno está vigente: se toma el más reciente que no esté `Cancelado`. El `Expirado` también cuenta:
 * desde HU-55 se cobra aunque el presupuesto esté vencido.
 */
function presupuestoVigente(presupuestos: PresupuestoDeBase[]): PresupuestoDeBase | undefined {
  return presupuestos
    .filter((p) => p.estado !== 'Cancelado')
    .sort((a, b) => b.id - a.id)
    .at(0);
}

/**
 * HU-14 + HU-13: registra una entrega de plata contra el evento y, si con ella el acumulado cruza
 * los umbrales de la máquina de estados (dominio.md:21), hace avanzar el evento **en la misma
 * transacción** que el pago:
 *
 * - acumulado ≥ 20% de la base de cobro → presupuesto `Confirmado` y evento `Reservado`. Acá es
 *   donde el salón queda tomado: HU-13 no tiene endpoint propio (sprint-02.md:116).
 * - acumulado = 100% de la base → evento `Cobrado`.
 *
 * Un pago único puede cruzar los dos umbrales; se aplican los dos, en ese orden.
 */
export async function registrarPago(
  eventoId: number,
  datos: CrearPago,
  repo: PagosRepositorio = pagosRepositorioReal,
) {
  const evento = await repo.buscarDetallado(eventoId);
  if (!evento) throw ErrorApi.noEncontrado(`No existe el evento ${eventoId}`);

  if (evento.estado === 'Cancelado' || evento.estado === 'Cobrado') {
    throw ErrorApi.conflicto(
      `El evento ${eventoId} no admite pagos (estado actual: ${evento.estado})`,
    );
  }

  const presupuesto = presupuestoVigente(evento.presupuestos);
  if (!presupuesto) {
    throw ErrorApi.conflicto(
      `El evento ${eventoId} no tiene un presupuesto vigente contra el que cobrar`,
    );
  }
  // RN-06 desde HU-55 (reunión con el cliente del 05/11/2026): se cobra aunque el presupuesto esté
  // Expirado, sin recalcularlo. La vigencia de 10 días es una leyenda para el cliente (RN-08); la
  // seña lo congela igual y lo pasa a Confirmado (Expirado → Confirmado).

  // RN-14 desde HU-53: cualquier medio activo vale en cualquier cobro, con factura o sin ella.
  const medioPago = await repo.buscarMedioPagoActivo(datos.medioPagoId);
  if (!medioPago) {
    throw ErrorApi.noEncontrado(`No existe un medio de pago activo con id ${datos.medioPagoId}`);
  }

  const base = calcularBaseDeCobro(presupuesto);
  const monto = new Prisma.Decimal(datos.monto);

  try {
    return await repo.crearEnTransaccion(async (tx) => {
      // Lo leído arriba puede haber cambiado mientras tanto: se vuelve a mirar con el evento bloqueado.
      const actual = await repo.bloquearEvento(eventoId, tx);
      const vigente = presupuestoVigente(actual.presupuestos);
      if (
        actual.estado !== evento.estado ||
        !vigente ||
        !calcularBaseDeCobro(vigente).equals(base)
      ) {
        throw ErrorApi.conflicto(MENSAJE_CAMBIO);
      }
      // Dentro de la transacción: el acumulado con el que se decide reservar tiene que ser el del
      // momento de escribir, no uno leído antes.
      const pagadoAntes = (await repo.sumarPagos(eventoId, tx)) ?? new Prisma.Decimal(0);
      const pagado = new Prisma.Decimal(pagadoAntes).plus(monto);
      // HU-52: lo apartado como excedente no paga nada de lo nuevo.
      const excedente = calcularExcedente(
        new Prisma.Decimal(pagadoAntes),
        await repo.sumarExcedente(eventoId, tx),
        base,
      );
      const aplicado = pagado.minus(excedente);

      // Decisión del PO: no se acepta plata de más. No existe el saldo a favor en el sistema.
      if (aplicado.greaterThan(base)) {
        const saldo = base.minus(aplicado.minus(monto));
        throw ErrorApi.reglaNegocio(
          `El importe supera el total a pagar: quedan $${saldo.toFixed(2)} de saldo`,
        );
      }

      const reservaElSalon =
        evento.estado === 'EnConsulta' && alcanza(aplicado, base, PORCENTAJE_SENA);

      // Sin franja horaria cargada no hay con qué evaluar RN-12, así que no se puede reservar. Se
      // rechaza el pago en vez de aceptarlo sin reservar (el cliente pagó y el salón quedaría
      // libre) o de reservar a ciegas (riesgo de vender dos veces la misma franja).
      // Lo mismo sin salón: una consulta social puede no tenerlo todavía (ADR 0008).
      // Los salones que ocupa el evento: varios a la vez (ADR 0011).
      const salonIds = evento.salones.map((s) => s.salonId);
      if (reservaElSalon && (salonIds.length === 0 || !evento.inicio || !evento.fin)) {
        throw ErrorApi.reglaNegocio(
          'Hay que agendar la distribución y el horario del evento antes de cobrar la seña',
        );
      }

      let consultasEnConflicto: Awaited<ReturnType<typeof repo.buscarConsultasSuperpuestas>> = [];

      // HU-50: un evento de varios días se reserva entero, con el horario y el salón de CADA día, y se
      // controla cada día por separado. Un día sin horario no se detecta con el resumen del evento y
      // fallaría al cerrar la transacción: se rechaza acá con un mensaje claro.
      const variosDias = esDeVariosDias(evento);
      if (reservaElSalon && variosDias) {
        const incompletos = evento.dias.filter(
          (dia) => !dia.inicio || !dia.fin || dia.salones.length === 0,
        );
        if (incompletos.length > 0) {
          throw ErrorApi.reglaNegocio(
            'Hay que agendar el horario y el salón de cada día del evento antes de cobrar la seña. ' +
              `Faltan: ${incompletos.map((dia) => textoDelDia(dia.fecha.toISOString().slice(0, 10))).join(', ')}`,
          );
        }
        const franjas = evento.dias.map((dia) => ({
          fecha: dia.fecha.toISOString().slice(0, 10),
          salonIds: dia.salones.map((s) => s.salonId),
          inicio: dia.inicio!,
          fin: dia.fin!,
        }));
        // RN-12 por día: se avisa de TODOS los choques, con su día, salón, evento y horario.
        const choques = await repo.buscarChoquesPorDia({ franjas, excluirEventoId: eventoId }, tx);
        if (choques.length > 0) {
          const { mensaje, detalles } = avisoDeChoques(choques, franjas.length, 'reservar');
          throw ErrorApi.conflicto(mensaje, detalles);
        }
        const porEvento = new Map<number, (typeof consultasEnConflicto)[number]>();
        for (const franja of franjas) {
          const delDia = await repo.buscarConsultasSuperpuestas(
            { ...franja, excluirEventoId: eventoId },
            tx,
          );
          for (const consulta of delDia) porEvento.set(consulta.id, consulta);
        }
        consultasEnConflicto = [...porEvento.values()];
      } else if (reservaElSalon && salonIds.length > 0 && evento.inicio && evento.fin) {
        const franja = {
          salonIds,
          inicio: evento.inicio,
          fin: evento.fin,
          excluirEventoId: eventoId,
        };
        // RN-12, parte "aplicación": informa con qué evento choca, algo que el error de la
        // constraint EXCLUDE de Postgres no dice.
        const solapado = await repo.buscarSolapamiento(franja, tx);
        if (solapado) {
          throw ErrorApi.conflicto(mensajeDeSolapamiento(solapado, salonIds));
        }
        consultasEnConflicto = await repo.buscarConsultasSuperpuestas(franja, tx);
      }

      const pago = await repo.crear(
        {
          eventoId,
          fecha: new Date(datos.fecha),
          monto,
          medioPagoId: datos.medioPagoId,
          observacion: datos.observacion,
        },
        tx,
      );

      let estadoEvento = actual.estado;
      if (reservaElSalon) {
        const reservado = await repo.confirmarPresupuestoYReservar(
          { eventoId, presupuestoId: presupuesto.id },
          tx,
        );
        estadoEvento = reservado.estado;
      }
      if (alcanza(aplicado, base, PORCENTAJE_TOTAL)) {
        const cobrado = await repo.marcarCobrado(eventoId, tx);
        estadoEvento = cobrado.estado;
      }

      return {
        pago,
        saldo: armarSaldo(
          base,
          pagado,
          presupuesto.requiereFactura,
          evento.senaRegistradaEn !== null || reservaElSalon,
          excedente,
        ),
        estadoEvento,
        reservoElSalon: reservaElSalon,
        consultasEnConflicto,
      };
    });
  } catch (error) {
    // Red de seguridad ante una carrera: dos pagos concurrentes sobre la misma franja pueden pasar
    // el pre-chequeo de buscarSolapamiento y chocar recién acá con la constraint EXCLUDE.
    if (esViolacionDeSolapamiento(error)) {
      throw ErrorApi.conflicto('El salón ya está reservado en ese horario');
    }
    throw error;
  }
}

type PagoParaHitos = {
  id: number;
  monto: Prisma.Decimal | string;
  creadoEn: Date;
  anuladoEn: Date | null;
};

/**
 * HU-21: marca en el historial el pago que completó la seña y el que completó el total, para que la
 * cuenta los destaque. Se recorren en orden de registro (`id`), que no siempre es el de `fecha`: la
 * fecha del pago la elige quien lo carga.
 *
 * - **Seña:** el pago registrado más cerca del instante de `senaRegistradaEn`, que se escribe en la
 *   misma transacción que ese pago. Se busca el más cercano y no «el último anterior» para no
 *   depender de que el reloj de la base y el del servidor coincidan al milisegundo. Un evento
 *   Reservado o Cobrado sin esa marca (datos anteriores a HU-13) usa el primero cuyo acumulado
 *   llega al 20% de la base actual. Un evento que nunca se reservó no tiene pago de seña.
 * - **Pago completo:** el último registrado, solo si el evento está Cobrado.
 *
 * Los pagos anulados (HU-35) no marcan ningún hito ni suman al acumulado. Si el anulado era el de la
 * seña, la seña queda sin pago marcado: el evento sigue Reservado y la cuenta avisa con `cubreSena`.
 */
export function marcarHitos<P extends PagoParaHitos>(
  pagos: P[],
  evento: { estado: string; senaRegistradaEn: Date | null },
  base: Prisma.Decimal,
): (P & { completaSena: boolean; completaPago: boolean })[] {
  const porRegistro = [...pagos].sort((a, b) => a.id - b.id);
  const vigentes = porRegistro.filter((pago) => pago.anuladoEn === null);

  let senaId: number | undefined;
  if (evento.senaRegistradaEn) {
    // El más cercano se busca entre todos: si es uno anulado, la seña se queda sin pago marcado en
    // vez de pasarle la marca a otro que no la completó.
    const instante = evento.senaRegistradaEn.getTime();
    const delInstante = porRegistro.reduce<P | undefined>(
      (masCercano, pago) =>
        !masCercano ||
        Math.abs(pago.creadoEn.getTime() - instante) <
          Math.abs(masCercano.creadoEn.getTime() - instante)
          ? pago
          : masCercano,
      undefined,
    );
    senaId = delInstante?.anuladoEn === null ? delInstante.id : undefined;
  } else if (evento.estado === 'Reservado' || evento.estado === 'Cobrado') {
    let acumulado = new Prisma.Decimal(0);
    senaId = vigentes.find((pago) => {
      acumulado = acumulado.plus(new Prisma.Decimal(pago.monto));
      return alcanza(acumulado, base, PORCENTAJE_SENA);
    })?.id;
  }
  const pagoCompletoId = evento.estado === 'Cobrado' ? vigentes.at(-1)?.id : undefined;

  return pagos.map((pago) => ({
    ...pago,
    completaSena: pago.id === senaId,
    completaPago: pago.id === pagoCompletoId,
  }));
}

// HU-21 (antes HU-14 C2): el historial de pagos del evento, con sus hitos, más el saldo.
export async function obtenerCuenta(
  eventoId: number,
  repo: PagosRepositorio = pagosRepositorioReal,
) {
  const evento = await repo.buscarDetallado(eventoId);
  if (!evento) throw ErrorApi.noEncontrado(`No existe el evento ${eventoId}`);

  // Un evento dado de baja (HU-22) tiene su presupuesto Cancelado y ninguno vigente. Su cuenta se
  // sigue midiendo contra ese presupuesto: si no, la base quedaría en 0 y lo pagado aparecería como
  // saldo a favor, cuando lo abonado no se reintegra (RN-06).
  const presupuesto =
    presupuestoVigente(evento.presupuestos) ??
    [...evento.presupuestos].sort((a, b) => b.id - a.id).at(0);
  const base = presupuesto ? calcularBaseDeCobro(presupuesto) : new Prisma.Decimal(0);
  const pagos = await repo.listarDeEvento(eventoId);
  const pagado = pagos
    .filter((pago) => pago.anuladoEn === null)
    .reduce((suma, pago) => suma.plus(new Prisma.Decimal(pago.monto)), new Prisma.Decimal(0));

  return {
    pagos: marcarHitos(pagos, evento, base),
    saldo: armarSaldo(
      base,
      pagado,
      presupuesto?.requiereFactura ?? false,
      evento.senaRegistradaEn !== null,
      // HU-52: el de los pagos vigentes.
      pagos
        .filter((pago) => pago.anuladoEn === null)
        .reduce((suma, pago) => suma.plus(pago.excedente), new Prisma.Decimal(0)),
    ),
  };
}

const MENSAJE_YA_ANULADO = 'El pago ya está anulado';

/**
 * HU-35 del Sprint 4: anula un pago registrado por error sin borrarlo. Queda en la cuenta con la
 * fecha y el usuario que lo anuló (PO, 06/11/2026) y deja de sumar a lo pagado. Anular es también la
 * forma de pasar un pago a otro evento del mismo cliente o de corregirlo: se anula y se registra de
 * nuevo (dominio.md, «Pasar un pago a otro evento»).
 *
 * El estado del evento, en la misma transacción que la anulación:
 * - `Cobrado` que queda por debajo del total → vuelve a `Reservado` hasta cobrar la diferencia.
 * - `Reservado` que queda por debajo de la seña → sigue `Reservado`; `saldo.cubreSena` lo avisa.
 *   No hay `Reservado → EnConsulta` en la máquina de estados (reunión 05/11/2026).
 *
 * Un evento `Cancelado` no admite anulaciones, igual que no admite pagos: su cuenta queda como
 * estaba al cancelarse.
 */
export async function anularPago(
  eventoId: number,
  pagoId: number,
  usuarioId: number,
  repo: PagosRepositorio = pagosRepositorioReal,
) {
  const evento = await repo.buscarDetallado(eventoId);
  if (!evento) throw ErrorApi.noEncontrado(`No existe el evento ${eventoId}`);

  const pago = await repo.buscarPago(pagoId);
  if (!pago || pago.eventoId !== eventoId) {
    throw ErrorApi.noEncontrado(`El evento ${eventoId} no tiene un pago ${pagoId}`);
  }
  if (evento.estado === 'Cancelado') {
    throw ErrorApi.conflicto('El evento está cancelado: sus pagos no se pueden anular');
  }
  if (pago.anuladoEn) throw ErrorApi.conflicto(MENSAJE_YA_ANULADO);

  return repo.crearEnTransaccion(async (tx) => {
    const actual = await repo.bloquearEvento(eventoId, tx);
    const presupuesto = presupuestoVigente(actual.presupuestos);
    const base = presupuesto ? calcularBaseDeCobro(presupuesto) : new Prisma.Decimal(0);

    // Dos anulaciones simultáneas pasan las dos el chequeo de arriba; solo una encuentra el pago
    // vigente al escribir.
    const anulados = await repo.anular({ pagoId, usuarioId }, tx);
    if (anulados === 0) throw ErrorApi.conflicto(MENSAJE_YA_ANULADO);

    const pagado = new Prisma.Decimal((await repo.sumarPagos(eventoId, tx)) ?? 0);

    // HU-52: con el pago anulado se va su parte del excedente, y la de ningún otro.
    const apartado = await repo.sumarExcedente(eventoId, tx);
    const aplicado = pagado.minus(calcularExcedente(pagado, apartado, base));

    let estadoEvento = actual.estado;
    if (estadoEvento === 'Cobrado' && !alcanza(aplicado, base, PORCENTAJE_TOTAL)) {
      estadoEvento = (await repo.volverAReservado(eventoId, tx)).estado;
    }

    return {
      pago: await repo.buscarPago(pagoId, tx),
      saldo: armarSaldo(
        base,
        pagado,
        presupuesto?.requiereFactura ?? false,
        evento.senaRegistradaEn !== null,
        apartado,
      ),
      estadoEvento,
    };
  });
}

// Sin filtros, los activos: es lo que usa el formulario de cobro. El listado de HU-20 pide también
// los dados de baja, para mostrar el estado de cada medio.
export async function listarMediosPago(
  { incluirInactivos }: FiltrosMediosPago = {},
  repo: PagosRepositorio = pagosRepositorioReal,
) {
  return incluirInactivos ? repo.listarTodosLosMediosPago() : repo.listarMediosPagoActivos();
}

/**
 * HU-19: alta de un medio de pago. Desde HU-53 vale en todos los cobros (RN-14). El nombre llega recortado por esquemaCrearMedioPago y es único sin distinguir
 * mayúsculas: «efectivo» choca con «Efectivo», aunque ese medio esté dado de baja.
 */
export async function crearMedioPago(
  datos: CrearMedioPago,
  repo: PagosRepositorio = pagosRepositorioReal,
) {
  const existente = await repo.buscarMedioPagoPorNombre(datos.nombre);
  if (existente) {
    throw ErrorApi.conflicto(`Ya existe un medio de pago llamado «${existente.nombre}»`);
  }
  return comoConflictoSiYaExiste(
    () => repo.crearMedioPago(datos),
    `Ya existe un medio de pago llamado «${datos.nombre}»`,
  );
}

// HU-33 del Sprint 4: modificar el nombre de un medio (desde HU-53, solo el nombre). 404 si no existe y
// 409 si el nombre ya es de otro medio, sin distinguir mayúsculas, como en el alta. Conservar el
// propio nombre, o cambiarle solo las mayúsculas, no choca.
export async function modificarMedioPago(
  id: number,
  datos: ModificarMedioPago,
  repo: PagosRepositorio = pagosRepositorioReal,
) {
  const medio = await repo.buscarMedioPagoPorId(id);
  if (!medio) throw ErrorApi.noEncontrado('No existe el medio de pago indicado');

  const conEseNombre = await repo.buscarMedioPagoPorNombre(datos.nombre);
  if (conEseNombre && conEseNombre.id !== id) {
    throw ErrorApi.conflicto(`Ya existe un medio de pago llamado «${conEseNombre.nombre}»`);
  }

  return comoConflictoSiYaExiste(
    () => repo.modificarMedioPago(id, datos),
    `Ya existe un medio de pago llamado «${datos.nombre}»`,
  );
}

/**
 * HU-39 del backlog: baja lógica (activo: false) o reactivación (activo: true) de un medio de pago,
 * igual que «Tarjeta» (RN-14). 404 si no existe. Repetir el estado que ya tiene no escribe, para no
 * dejar un cambio vacío en la auditoría. No se puede dar de baja el último medio activo: sin medios
 * no se puede registrar ningún cobro (propuesta del Sprint 6, a confirmar con el PO).
 */
export async function cambiarEstadoMedioPago(
  id: number,
  activo: boolean,
  repo: PagosRepositorio = pagosRepositorioReal,
) {
  const medio = await repo.buscarMedioPagoPorId(id);
  if (!medio) throw ErrorApi.noEncontrado('No existe el medio de pago indicado');
  if (medio.activo === activo) return medio;

  if (!activo) {
    const activos = await repo.listarMediosPagoActivos();
    if (activos.length <= 1) {
      throw ErrorApi.reglaNegocio(
        `No se puede dar de baja «${medio.nombre}»: es el único medio de pago activo y sin medios no se pueden registrar cobros`,
      );
    }
  }

  return repo.cambiarEstadoMedioPago(id, activo);
}
