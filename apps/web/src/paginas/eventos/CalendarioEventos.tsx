import type { EventoAgenda } from '@confluens/shared';
import type { EventContentArg, EventInput } from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import FullCalendar from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/timegrid';

import { resumenDelEvento } from '@/lib/dias-del-evento';
import { fechaISO, fechaLocal, nombreCompleto, nombresDeSalones } from '@/lib/formato';
import { ESTADOS } from './estado-evento';

// Un evento Reservado o Cobrado siempre tiene horario (lo fija agendar()), pero un EnConsulta o un
// Cancelado pueden no tenerlo: esos se muestran en la franja "Sin horario" de la fecha pedida.
//
// `inicio` y `fin` son instantes y viajan en UTC: el calendario los pasa a hora local solo. `fecha`,
// en cambio, es una fecha de calendario que llega como medianoche UTC, y tomarla tal cual dejaba al
// evento un día antes en Argentina: por eso pasa por fechaLocal().
//
// Pruebas manuales (08/12/2026): un evento de varios días se dibujaba como un solo bloque del primer
// inicio al último fin, que en la vista de día o de semana tapaba también las noches. Ahora cada día
// es un bloque propio, con su horario, sus salones y sus personas; todos llevan al mismo evento.
function comoEventosDelCalendario(evento: EventoAgenda): EventInput[] {
  const { color } = ESTADOS[evento.estado];
  const textoDeSalones = (salones: { nombre: string }[]) =>
    `${salones.length > 1 ? 'Salones' : 'Salón'} ${nombresDeSalones(salones, 'a definir')}`;
  // Con etiqueta, primero la etiqueta: en un casillero chico es lo que identifica a la empresa.
  const cliente = evento.cliente.etiqueta
    ? `${evento.cliente.etiqueta.nombre} · ${nombreCompleto(evento.cliente)}`
    : nombreCompleto(evento.cliente);
  const comun = {
    backgroundColor: color,
    borderColor: color,
    textColor: '#f6f1ea', // crema
  };
  if (evento.dias.length <= 1) {
    const salon = textoDeSalones(evento.salones);
    return [
      {
        ...comun,
        id: String(evento.id),
        title: salon,
        start: evento.inicio ?? fechaLocal(evento.fecha),
        end: evento.fin ?? undefined,
        allDay: !evento.inicio,
        extendedProps: {
          eventoId: evento.id,
          salon,
          cliente,
          personas: resumenDelEvento(evento).personas,
        },
      },
    ];
  }
  return evento.dias.map((dia, i) => {
    const salon = textoDeSalones(dia.salones.length > 0 ? dia.salones : evento.salones);
    return {
      ...comun,
      id: `${evento.id}-${dia.id}`,
      title: salon,
      start: dia.inicio ?? fechaLocal(dia.fecha),
      end: dia.fin ?? undefined,
      allDay: !dia.inicio,
      extendedProps: {
        eventoId: evento.id,
        salon,
        cliente,
        personas: `${dia.cantidadPersonas} personas`,
        dia: `Día ${i + 1} de ${evento.dias.length}`,
      },
    };
  });
}

// El título por defecto es una sola línea: se reemplaza para que cada evento muestre el horario, el
// salón, el cliente y la cantidad de personas, que es lo que pide el criterio 1.
function ContenidoEvento(arg: EventContentArg) {
  const { salon, cliente, personas, dia } = arg.event.extendedProps as {
    salon: string;
    cliente: string;
    personas: string;
    dia?: string;
  };
  return (
    <div className="overflow-hidden px-0.5 leading-tight">
      <p className="truncate text-[0.7rem] font-semibold">
        {arg.timeText && <span className="font-normal opacity-80">{arg.timeText} </span>}
        {salon}
      </p>
      <p className="truncate text-[0.65rem] opacity-90">
        {dia && <span className="font-semibold">{dia} · </span>}
        {cliente} · {personas}
      </p>
    </div>
  );
}

// Calendario de la agenda (HU-15), con las vistas mensual, semanal y diaria. No decide qué eventos
// trae: los recibe ya filtrados y avisa por onRango qué ventana de fechas quedó visible, para que
// el contenedor se la pase a la API al cambiar de mes o de vista.
//
// Tampoco abre el evento: avisa cuál se tocó y con qué elemento del DOM, que es a lo que el
// contenedor le ancla la tarjeta de resumen. `fechaVisible` y `vistaVisible` entran como valores
// iniciales (FullCalendar los lee solo al montarse) y vuelven por onPosicion, para que al volver
// del detalle el calendario reabra donde estaba.
export function CalendarioEventos({
  eventos,
  seleccionadoId,
  fechaVisible,
  vistaVisible,
  onSeleccionar,
  onRango,
  onPosicion,
}: {
  eventos: EventoAgenda[];
  seleccionadoId: number | null;
  fechaVisible: string;
  vistaVisible: string;
  onSeleccionar: (id: number, ancla: HTMLElement) => void;
  onRango: (desde: string, hasta: string) => void;
  onPosicion: (fecha: string, vista: string) => void;
}) {
  return (
    <div className="calendario-agenda rounded-xl bg-card p-3 ring-1 ring-border sm:p-4">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        locale={esLocale}
        initialView={vistaVisible}
        initialDate={fechaVisible}
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek,timeGridDay',
        }}
        buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana', day: 'Día' }}
        // Por defecto omite los minutos en punto y muestra "18" en lugar de "18:00".
        eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        slotLabelFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
        events={eventos.flatMap(comoEventosDelCalendario)}
        // Sin esto la vista mensual dibuja los eventos con horario como un punto de color y texto
        // suelto, y el color del estado —que es lo que los distingue— casi no se ve.
        eventDisplay="block"
        eventContent={ContenidoEvento}
        // El evento con la tarjeta abierta se marca con un filete dorado: la tarjeta tapa parte de
        // la grilla y sin esto se pierde de vista cuál se está mirando.
        // Los días de un mismo evento se marcan juntos y abren el mismo evento.
        eventClassNames={({ event }) =>
          event.extendedProps['eventoId'] === seleccionadoId ? ['evento-seleccionado'] : []
        }
        eventClick={(click) => {
          click.jsEvent.preventDefault();
          onSeleccionar(Number(click.event.extendedProps['eventoId']), click.el);
        }}
        // activeEnd es exclusivo y la API toma `hasta` inclusive: se pide un día menos.
        datesSet={({ view }) => {
          const ultimoDia = new Date(view.activeEnd);
          ultimoDia.setDate(ultimoDia.getDate() - 1);
          onRango(fechaISO(view.activeStart), fechaISO(ultimoDia));
          // currentStart y no activeStart: en la vista mensual activeStart suele caer en el mes
          // anterior (los días que completan la primera semana) y al volver abriría ese mes.
          onPosicion(fechaISO(view.currentStart), view.type);
        }}
        // El día entero, sin recortar: un evento de noche puede terminar pasada la medianoche y
        // acotar la franja horaria lo dejaría pegado al borde, en un horario que no es el suyo. La
        // vista arranca scrolleada a la mañana para no abrir en medio de la madrugada.
        scrollTime="09:00:00"
        // Los eventos sin horario (EnConsulta, o un Cancelado que nunca se agendó) caen en esta
        // franja; si se la saca, desaparecen de las vistas semanal y diaria.
        allDayText="Sin horario"
        nowIndicator
        dayMaxEvents={3} // con más de 3 en un día aparece "+N más", que los despliega
        // Alto fijo para que la grilla horaria scrollee por dentro en vez de estirar la página con
        // las 24 horas, y para que el calendario no cambie de tamaño al pasar de mes.
        height={720}
        expandRows
      />
    </div>
  );
}
