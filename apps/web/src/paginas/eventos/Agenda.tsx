import {
  ESTADOS_QUE_OCUPAN_SALON,
  horaDelEvento,
  type EstadoEvento,
  type EventoAgenda,
} from '@confluens/shared';
import { ArrowLeft, CalendarDays, Clock, History, Users } from 'lucide-react';
import { Popover } from 'radix-ui';
import { type ReactNode, useState } from 'react';

import { BadgeTipoEvento } from '@/components/BadgeTipoEvento';
import { EtiquetaCliente } from '@/components/EtiquetaCliente';
import { Cargando } from '@/components/PantallaDeCarga';
import { Button } from '@/components/ui/button';
import { IconoEstado } from '@/components/IconoEstado';
import { useAgenda } from '@/hooks/use-eventos';
import { useSalones } from '@/hooks/use-salones';
import { horarioDeLosDias, resumenDelEvento } from '@/lib/dias-del-evento';
import { fechaLocal, formatearPesos, hoyISO, nombreCompleto } from '@/lib/formato';
import { armadoDelEvento, nombresDeSalones } from '@/lib/formato';
import { cn } from '@/lib/utils';
import { CalendarioEventos } from './CalendarioEventos';
import { EditarConsulta } from '@/paginas/presupuestos/EditarConsulta';

import { ComandaEvento } from './ComandaEvento';
import { DetalleEvento } from './DetalleEvento';
import type { DiaEnLaAgenda } from './dia-en-la-agenda';
import { ESTADOS, ESTADOS_DEL_FILTRO } from './estado-evento';
import { ordenarParaLaLista } from './orden-de-la-lista';
import { TarjetaResumenEvento } from './TarjetaResumenEvento';

export type VistaAgenda = 'calendario' | 'lista';

const hora = (instante: string | null) => (instante ? horaDelEvento(instante) : null);

// Chip de filtro: se usa igual para los salones y para los estados.
function Chip({
  activo,
  onClick,
  title,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
        activo ? 'border-bordo bg-bordo text-crema' : 'border-border bg-card hover:bg-muted/60',
      )}
    >
      {children}
    </button>
  );
}

// El día de la lista: el número grande y el día de la semana abajo.
function DiaDeLaLista({ fecha }: { fecha: Date }) {
  return (
    <div className="w-12 text-center">
      <p className="font-serif text-2xl leading-none font-semibold text-bordo">{fecha.getDate()}</p>
      <p className="text-[0.65rem] text-muted-foreground uppercase">
        {fecha.toLocaleDateString('es-AR', { weekday: 'short' })}
      </p>
    </div>
  );
}

// El filtro de la pestaña Eventos por fecha (Franco, 08/12/2026): los que vienen, los que ya
// pasaron o todos. Por defecto todos, como estaba.
type Momento = 'todos' | 'proximos' | 'pasados';

const OPCIONES_DE_MOMENTO: { valor: Momento; texto: string; ayuda: string }[] = [
  { valor: 'todos', texto: 'Todos', ayuda: 'Los próximos arriba y los pasados al final' },
  { valor: 'proximos', texto: 'Próximos', ayuda: 'Desde hoy, del más cercano al más lejano' },
  {
    valor: 'pasados',
    texto: 'Pasados',
    ayuda: 'Los que ya terminaron, del más reciente al más viejo',
  },
];

// La lista de siempre: los eventos agrupados por mes, con el detalle a un clic. Convive con el
// calendario porque para "¿qué hay en noviembre?" se lee de un tirón, sin pasar de día en día.
function ListaDeEventos({
  eventos,
  momento,
  seleccionadoId,
  onSeleccionar,
}: {
  eventos: EventoAgenda[];
  momento: Momento;
  seleccionadoId: number | null;
  onSeleccionar: (id: number, ancla: HTMLElement) => void;
}) {
  // Pruebas manuales (08/12/2026): arriba el próximo evento y hacia abajo los más lejanos; los que
  // ya pasaron, al final y del más reciente al más viejo.
  const ordenados = ordenarParaLaLista(eventos, hoyISO());
  const proximos = momento === 'pasados' ? [] : ordenados.proximos;
  const pasados = momento === 'proximos' ? [] : ordenados.pasados;
  const porMes = (lista: EventoAgenda[]) => {
    const meses = new Map<string, EventoAgenda[]>();
    for (const evento of lista) {
      const mes = fechaLocal(evento.fecha).toLocaleDateString('es-AR', {
        month: 'long',
        year: 'numeric',
      });
      meses.set(mes, [...(meses.get(mes) ?? []), evento]);
    }
    return [...meses];
  };
  const grupos = [
    ...porMes(proximos).map(([mes, delMes]) => ({ clave: `proximo-${mes}`, mes, delMes })),
    ...porMes(pasados).map(([mes, delMes]) => ({ clave: `pasado-${mes}`, mes, delMes })),
  ];
  const primerPasado = grupos.findIndex((grupo) => grupo.clave.startsWith('pasado-'));

  return (
    <div className="space-y-6">
      {momento !== 'pasados' && proximos.length === 0 && (
        <p className="rounded-xl bg-card px-5 py-4 text-sm text-muted-foreground ring-1 ring-border">
          No hay eventos próximos con estos filtros.
        </p>
      )}
      {momento === 'pasados' && pasados.length === 0 && (
        <p className="rounded-xl bg-card px-5 py-4 text-sm text-muted-foreground ring-1 ring-border">
          No hay eventos pasados con estos filtros.
        </p>
      )}
      {grupos.map(({ clave, mes, delMes }, i) => (
        <section key={clave}>
          {i === primerPasado && momento === 'todos' && (
            // Una franja llena, y no solo un título: el corte se tiene que ver al recorrer la lista.
            <div className="mt-10 mb-6 flex items-center gap-3 rounded-xl bg-bordo px-5 py-4 text-crema">
              <History className="size-6 shrink-0" aria-hidden />
              <div>
                <h2 className="font-serif text-xl font-semibold">Eventos pasados</h2>
                <p className="text-sm">Desde acá, los que ya terminaron</p>
              </div>
            </div>
          )}
          <h3 className="mb-3 text-xs font-semibold tracking-[0.2em] text-dorado-texto uppercase first-letter:uppercase">
            {mes}
          </h3>
          <ul className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-border">
            {delMes.map((evento) => {
              const fecha = fechaLocal(evento.fecha);
              const estado = ESTADOS[evento.estado];
              const desde = hora(evento.inicio);
              const hasta = hora(evento.fin);
              // HU-50: el rango de personas, y hasta cuándo dura si son varios días.
              const resumen = resumenDelEvento(evento);
              return (
                <li key={evento.id}>
                  <button
                    type="button"
                    onClick={(click) => onSeleccionar(evento.id, click.currentTarget)}
                    aria-expanded={seleccionadoId === evento.id}
                    className={cn(
                      'flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/60',
                      seleccionadoId === evento.id && 'bg-muted/60',
                    )}
                  >
                    {/* Pruebas manuales (08/12/2026): un evento de varios días muestra el primero y
                        el último, «9 MIÉ – 12 SÁB», y no solo el día en que empieza. */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <DiaDeLaLista fecha={fecha} />
                      {resumen.dias > 1 && (
                        <>
                          <span className="text-muted-foreground" aria-hidden>
                            –
                          </span>
                          <DiaDeLaLista fecha={fechaLocal(evento.fechaFin)} />
                        </>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {evento.salones.length > 1 ? 'Salones' : 'Salón'}{' '}
                        {nombresDeSalones(evento.salones, 'a definir')}
                        {armadoDelEvento(evento) && (
                          <span className="font-normal text-muted-foreground">
                            {' '}
                            · {armadoDelEvento(evento)}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-sm text-muted-foreground">
                        {nombreCompleto(evento.cliente)}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <BadgeTipoEvento evento={evento} />
                        <EtiquetaCliente etiqueta={evento.cliente.etiqueta} />
                      </div>
                      <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        {resumen.dias > 1 && (
                          <span className="inline-flex items-center gap-1 font-medium text-bordo">
                            <CalendarDays className="size-3" /> al{' '}
                            {fechaLocal(evento.fechaFin).toLocaleDateString('es-AR', {
                              day: '2-digit',
                              month: '2-digit',
                            })}{' '}
                            · {resumen.dias} días
                          </span>
                        )}
                        {resumen.dias > 1
                          ? horarioDeLosDias(evento.dias) && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3" /> {horarioDeLosDias(evento.dias)}
                              </span>
                            )
                          : desde &&
                            hasta && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="size-3" /> {desde} a {hasta}
                              </span>
                            )}
                        <span className="inline-flex items-center gap-1">
                          <Users className="size-3" /> {resumen.personas}
                          {resumen.dias > 1 && resumen.jornada?.startsWith('Varía') && (
                            <span> · {resumen.jornada}</span>
                          )}
                        </span>
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                          estado.clase,
                        )}
                      >
                        <IconoEstado estado={evento.estado} />
                        {estado.etiqueta}
                      </span>
                      {evento.totalPresupuesto && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatearPesos(evento.totalPresupuesto)} sin IVA
                        </p>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// Agenda de eventos del personal interno (HU-15). El calendario (mensual, semanal y diaria) y la
// lista por mes muestran los mismos eventos ya filtrados por la API; al tocar uno se abre su
// resumen sobre la agenda, y desde ahí el detalle completo: el presupuesto vigente, los pagos y la
// cancelación.
//
// El clic no cambia de pantalla a propósito: casi siempre se mira la agenda para ubicar un evento
// entre varios, y perder el mes que se estaba recorriendo para leer cuatro datos obligaba a volver
// y a buscarlo de nuevo.
//
// Por defecto se ven los estados que ocupan el salón: así una franja sin eventos en un salón se
// lee como disponible aunque haya consultas EnConsulta sobre ella (criterio 5), y los Cancelado
// quedan afuera hasta que se los pida (criterio 2). Tres eventos el mismo día y horario en salones
// distintos se ven los tres: el filtro de salón es opcional y acepta varios a la vez.
/**
 * La agenda de eventos en una de sus dos vistas. Cada una es su propia pestaña del panel: «Agenda»
 * es el calendario y «Eventos» la lista agrupada por mes (decisión de Franco, 16/10/2026). Antes
 * convivían en la misma pestaña con un conmutador.
 */
export function Agenda({
  vista,
  diaInicial = null,
  reinicio,
}: {
  vista: VistaAgenda;
  // Cambia con cada navegación del panel; ver más abajo.
  reinicio?: string;
  // «Ver en la agenda» desde la cuenta del evento: abre el calendario en ese día, con el estado del
  // evento sumado al filtro para que se vea aunque no ocupe el salón.
  diaInicial?: DiaEnLaAgenda | null;
}) {
  const [salonId, setSalonId] = useState<number[]>([]);
  const [momento, setMomento] = useState<Momento>('todos');
  const [estado, setEstado] = useState<EstadoEvento[]>(() =>
    diaInicial?.estado && !ESTADOS_QUE_OCUPAN_SALON.includes(diaInicial.estado)
      ? [...ESTADOS_QUE_OCUPAN_SALON, diaInicial.estado]
      : [...ESTADOS_QUE_OCUPAN_SALON],
  );
  // Ventana visible del calendario; la manda él mismo al cambiar de mes o de vista.
  const [rango, setRango] = useState<{ desde: string; hasta: string } | null>(null);
  const [eventoAbierto, setEventoAbierto] = useState<number | null>(null);
  // El evento cuyo resumen está abierto, con el elemento al que se le ancla la tarjeta y de dónde
  // salió (de eso depende de qué lado abrirla). Se guarda el id y no el evento: la agenda se
  // refresca sola y así la tarjeta muestra siempre la última versión.
  const [resumen, setResumen] = useState<{
    id: number;
    ancla: HTMLElement;
    origen: VistaAgenda;
  } | null>(null);
  // Dónde quedó parado el calendario. FullCalendar se desmonta al abrir el detalle, así que sin
  // esto volvería siempre al mes de hoy en la vista mensual.
  const [posicion, setPosicion] = useState(() =>
    diaInicial
      ? { fecha: diaInicial.fecha, vista: 'timeGridDay' }
      : { fecha: hoyISO(), vista: 'dayGridMonth' },
  );
  // HU-15 → HU-11: desde el evento se abre el detalle de su presupuesto.
  const [presupuestoAbierto, setPresupuestoAbierto] = useState<number | null>(null);
  // Comanda de cocina del evento confirmado, para imprimir. Tiene prioridad sobre las otras dos
  // vistas: se abre tanto desde el detalle del evento como desde el del presupuesto.
  // La comanda abierta: el presupuesto y, si se pidió la de un día, su índice.
  const [comandaAbierta, setComandaAbierta] = useState<{
    presupuestoId: number;
    dia?: number;
  } | null>(null);
  const abrirComanda = (presupuestoId: number, dia?: number) =>
    setComandaAbierta({ presupuestoId, dia });

  // Tocar la pestaña activa (o el logo) estando adentro de un detalle vuelve al listado: el panel manda
  // una señal nueva en cada navegación y acá se cierra lo que estaba abierto. Se compara en el render
  // y no con un efecto para no pintar un cuadro con el detalle viejo.
  // La posición del calendario no se toca: es el mes que se estaba recorriendo.
  const [reinicioVisto, setReinicioVisto] = useState(reinicio);
  if (reinicioVisto !== reinicio) {
    setReinicioVisto(reinicio);
    setResumen(null);
    setEventoAbierto(null);
    setPresupuestoAbierto(null);
    setComandaAbierta(null);
  }

  const salones = useSalones();
  const enCalendario = vista === 'calendario';
  // La lista no acota por fechas: muestra la agenda completa agrupada por mes. El calendario, en
  // cambio, pide solo lo que entra en la ventana visible, y hasta saber cuál es no pide nada.
  const agenda = useAgenda(
    {
      ...(enCalendario && rango ? rango : {}),
      salonId: salonId.length > 0 ? salonId : undefined,
      estado,
    },
    !enCalendario || rango !== null,
  );

  function alternarSalon(id: number) {
    setResumen(null);
    setSalonId((actuales) =>
      actuales.includes(id) ? actuales.filter((otro) => otro !== id) : [...actuales, id],
    );
  }

  // Sin ningún estado elegido la API devolvería igual los que ocupan el salón, y la pantalla
  // quedaría mintiendo: se deja siempre al menos uno.
  function alternarEstado(valor: EstadoEvento) {
    setResumen(null);
    setEstado((actuales) => {
      const siguientes = actuales.includes(valor)
        ? actuales.filter((otro) => otro !== valor)
        : [...actuales, valor];
      return siguientes.length > 0 ? siguientes : actuales;
    });
  }

  if (comandaAbierta !== null) {
    return (
      <ComandaEvento
        presupuestoId={comandaAbierta.presupuestoId}
        dia={comandaAbierta.dia}
        onVolver={() => setComandaAbierta(null)}
      />
    );
  }

  if (eventoAbierto !== null && presupuestoAbierto !== null) {
    const volverAlEvento = () => setPresupuestoAbierto(null);
    return (
      <EditarConsulta
        key={presupuestoAbierto}
        id={presupuestoAbierto}
        textoVolver="Volver al evento"
        textoVolverAlGuardar="Volver al evento"
        onVolver={volverAlEvento}
        onGuardada={volverAlEvento}
        onDadaDeBaja={volverAlEvento}
        onImprimirComanda={abrirComanda}
      />
    );
  }

  if (eventoAbierto !== null) {
    return (
      <div className="space-y-2">
        <Button variant="ghost" size="sm" onClick={() => setEventoAbierto(null)}>
          <ArrowLeft /> {enCalendario ? 'Volver a la agenda' : 'Volver a los eventos'}
        </Button>
        <DetalleEvento
          eventoId={eventoAbierto}
          onVerPresupuesto={setPresupuestoAbierto}
          onImprimirComanda={abrirComanda}
          // HU-24: la consulta nueva creada con «Repetir evento» se abre en su lugar.
          onAbrirConsulta={(presupuestoId, eventoId) => {
            setEventoAbierto(eventoId);
            setPresupuestoAbierto(presupuestoId);
          }}
        />
      </div>
    );
  }

  const eventos = agenda.data ?? [];
  const eventoDelResumen = resumen ? (eventos.find(({ id }) => id === resumen.id) ?? null) : null;

  function verEventoCompleto(id: number) {
    setResumen(null);
    setEventoAbierto(id);
  }

  return (
    <div className="space-y-5">
      {/* Dentro de la tarjeta de filtros y en absoluto: aparecer y desaparecer en cada cambio de mes
          no tiene que correr nada de lugar. */}
      <div className="relative space-y-3 rounded-xl bg-card p-4 ring-1 ring-border">
        {agenda.isFetching && (
          <p className="absolute top-2 right-3 text-xs text-muted-foreground">Actualizando…</p>
        )}
        <div>
          <p className="mb-2 text-xs font-semibold tracking-[0.15em] text-dorado-texto uppercase">
            Salones
          </p>
          <div className="flex flex-wrap gap-2">
            <Chip activo={salonId.length === 0} onClick={() => setSalonId([])}>
              Todos
            </Chip>
            {(salones.data ?? []).map((salon) => (
              <Chip
                key={salon.id}
                activo={salonId.includes(salon.id)}
                onClick={() => alternarSalon(salon.id)}
              >
                {salon.nombre}
              </Chip>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold tracking-[0.15em] text-dorado-texto uppercase">
            Estado
          </p>
          <div className="flex flex-wrap gap-2">
            {ESTADOS_DEL_FILTRO.map((valor) => (
              <Chip
                key={valor}
                activo={estado.includes(valor)}
                onClick={() => alternarEstado(valor)}
                title={ESTADOS[valor].ayuda}
              >
                {/* Aro crema alrededor del punto: sobre el chip activo, que es bordó, un punto
                    oscuro se pierde (el negro da 1.57:1) y el crema lo despega. Sobre el chip
                    inactivo el aro queda invisible contra la tarjeta, que es lo que se busca. Es
                    `ring` y no `border` porque el borde le comería 2px al color dentro de un punto
                    de 8px. */}
                <span
                  className="size-2 rounded-full ring-1 ring-crema"
                  style={{ backgroundColor: ESTADOS[valor].color }}
                />
                <IconoEstado estado={valor} />
                {ESTADOS[valor].etiqueta}
              </Chip>
            ))}
          </div>
        </div>
        {vista === 'lista' && (
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.15em] text-dorado-texto uppercase">
              Fecha
            </p>
            <div className="flex flex-wrap gap-2">
              {OPCIONES_DE_MOMENTO.map((opcion) => (
                <Chip
                  key={opcion.valor}
                  activo={momento === opcion.valor}
                  onClick={() => {
                    setResumen(null);
                    setMomento(opcion.valor);
                  }}
                  title={opcion.ayuda}
                >
                  {opcion.texto}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </div>

      {agenda.isError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          No se pudo cargar la agenda.
        </p>
      )}

      {vista === 'calendario' ? (
        <CalendarioEventos
          eventos={eventos}
          seleccionadoId={eventoDelResumen?.id ?? null}
          fechaVisible={posicion.fecha}
          vistaVisible={posicion.vista}
          onSeleccionar={(id, ancla) => setResumen({ id, ancla, origen: 'calendario' })}
          onRango={(desde, hasta) => setRango({ desde, hasta })}
          onPosicion={(fecha, vista) => setPosicion({ fecha, vista })}
        />
      ) : agenda.isLoading ? (
        <Cargando texto="Cargando la agenda…" />
      ) : eventos.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-12 text-center">
          <CalendarDays className="mx-auto size-8 text-dorado" />
          <p className="mt-3 font-medium">No hay eventos para mostrar</p>
          <p className="text-sm text-muted-foreground">
            Probá con otros salones o estados. Los eventos aparecen acá cuando se reservan desde una
            consulta.
          </p>
        </div>
      ) : (
        <ListaDeEventos
          eventos={eventos}
          momento={momento}
          seleccionadoId={eventoDelResumen?.id ?? null}
          onSeleccionar={(id, ancla) => setResumen({ id, ancla, origen: 'lista' })}
        />
      )}

      {/* El resumen del evento, anclado al evento que se tocó. El Popover de radix ya trae cerrar
          con Esc y con un clic afuera, y el foco vuelve solo. virtualRef apunta al elemento tal
          cual, así la tarjeta lo sigue si la página scrollea. */}
      <Popover.Root
        open={eventoDelResumen !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setResumen(null);
        }}
      >
        {resumen && <Popover.Anchor virtualRef={{ current: resumen.ancla }} />}
        <Popover.Portal>
          {/* Al costado del evento en el calendario, que es angosto y deja lugar; debajo y a la
              derecha de la fila de la lista, que ocupa todo el ancho y no deja ninguno. */}
          <Popover.Content
            side={resumen?.origen === 'lista' ? 'bottom' : 'right'}
            align={resumen?.origen === 'lista' ? 'end' : 'start'}
            sideOffset={8}
            collisionPadding={16}
            className="z-50 w-[380px] max-w-[calc(100vw-2rem)] rounded-xl bg-popover p-4 text-popover-foreground shadow-lg ring-1 ring-border"
          >
            {eventoDelResumen && (
              <TarjetaResumenEvento
                evento={eventoDelResumen}
                onCerrar={() => setResumen(null)}
                onVerEvento={() => verEventoCompleto(eventoDelResumen.id)}
              />
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
