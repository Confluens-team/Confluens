import { desglosarIva, type EstadoConsulta, type FiltrosPresupuestos } from '@confluens/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileCheck,
  FileText,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { type MouseEvent, useEffect, useState } from 'react';

import { Cargando } from '@/components/PantallaDeCarga';
import { SelectorFecha } from '@/components/SelectorFechaHora';
import { BadgeTipoEvento } from '@/components/BadgeTipoEvento';
import { EtiquetaCliente } from '@/components/EtiquetaCliente';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IconoEstado } from '@/components/IconoEstado';
import { useOcultarConsulta, usePresupuestos } from '@/hooks/use-presupuestos';
import { ErrorApiCliente } from '@/lib/api';
import { fechaLocal, formatearPesos, nombreCompleto, nombresDeSalones } from '@/lib/formato';
import { textoDeDias } from '@/lib/rango-de-fechas';
import { COLORES_TIPO_EVENTO } from '@/lib/tipo-evento';
import { cn } from '@/lib/utils';
import { esConsultaNueva } from '@/paginas/panel/consultas-nuevas';

import { CotizarEvento } from './CotizarEvento';
import { EditarConsulta } from './EditarConsulta';

// Los Confirmado no aparecen: pasan a la agenda de eventos.
const ESTADOS: { valor: EstadoConsulta; clase: string }[] = [
  { valor: 'Estimado', clase: 'bg-estado-consulta-fondo text-estado-consulta-texto' },
  { valor: 'Expirado', clase: 'bg-estado-expirado-fondo text-estado-expirado-texto' },
  { valor: 'Cancelado', clase: 'bg-estado-cancelado-fondo text-estado-cancelado-texto' },
];

const claseDeEstado = (estado: string) => ESTADOS.find((e) => e.valor === estado)?.clase ?? '';

const fechaCorta = (fecha: Date) =>
  fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });

// Seguimiento con el cliente: el aviso por WhatsApp y el envío formal del PDF. Encendido si se
// hizo, apagado si no; el title dice cuándo.
function IconoSeguimiento({
  Icono,
  hecho,
  texto,
}: {
  Icono: typeof MessageCircle;
  hecho: string | null;
  texto: string;
}) {
  const titulo = hecho
    ? `${texto} el ${fechaCorta(new Date(hecho))}`
    : `Sin ${texto.toLowerCase()}`;
  return (
    <span title={titulo} aria-label={titulo} role="img">
      <Icono className={cn('size-3.5', hecho ? 'text-emerald-700' : 'text-muted-foreground/40')} />
    </span>
  );
}

// En la columna de vigencia el año va con dos dígitos para que la tabla entre sin scroll.
const fechaCompacta = (fecha: Date) =>
  fecha.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });

// HU-10: las consultas del personal (cada una es un presupuesto no confirmado), de la más reciente a
// la más antigua por emisión. Filtra por estado, cliente y rango de fechas del evento; las Expirado
// llevan el aviso de RN-08. De los importes el listado muestra el total con IVA y el subtotal sin
// IVA: el desglose completo que pide RN-05 (subtotal, IVA 21% y total) va en el presupuesto, que es
// la consulta y el documento imprimible, no en un índice de muchos. Tres columnas de importes era
// lo que no dejaba entrar la tabla sin scroll horizontal. Cada fila abre la consulta (HU-12).
export function ListadoConsultas({ reinicio }: { reinicio?: string }) {
  const [estado, setEstado] = useState<EstadoConsulta | undefined>();
  const [textoCliente, setTextoCliente] = useState('');
  const [cliente, setCliente] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [abierta, setAbierta] = useState<number | null>(null);
  // Lo que pasó con la última consulta que se cerró (guardada o dada de baja).
  const [aviso, setAviso] = useState<string | null>(null);
  // Cargando a mano una consulta que llegó por teléfono, WhatsApp o en persona (A1 del Sprint 6).
  const [creando, setCreando] = useState(false);

  // Tocar la pestaña activa (o el logo) estando adentro de un detalle vuelve al listado: el panel manda
  // una señal nueva en cada navegación y acá se cierra lo que estaba abierto. Se compara en el render
  // y no con un efecto para no pintar un cuadro con el detalle viejo.
  const [reinicioVisto, setReinicioVisto] = useState(reinicio);
  if (reinicioVisto !== reinicio) {
    setReinicioVisto(reinicio);
    setAbierta(null);
    setCreando(false);
  }

  // La búsqueda por cliente espera a que se deje de escribir para no pedir una vez por tecla.
  useEffect(() => {
    const espera = setTimeout(() => setCliente(textoCliente.trim()), 300);
    return () => clearTimeout(espera);
  }, [textoCliente]);

  // Un rango invertido lo rechaza la API (400): no se pide hasta que se corrija.
  const rangoInvalido = !!desde && !!hasta && desde > hasta;
  const filtros: FiltrosPresupuestos = rangoInvalido
    ? { estado, cliente }
    : { estado, cliente, desde, hasta };
  const presupuestos = usePresupuestos(filtros);
  const ocultarConsulta = useOcultarConsulta();

  const hayFiltros = !!estado || !!textoCliente.trim() || !!desde || !!hasta;
  function limpiarFiltros() {
    setEstado(undefined);
    setTextoCliente('');
    setCliente('');
    setDesde('');
    setHasta('');
  }

  // El tacho de una consulta Cancelada: la saca del listado sin borrarla (HU-22 pide conservarla).
  // stopPropagation porque toda la fila abre la consulta.
  function ocultar(evento: MouseEvent, id: number) {
    evento.stopPropagation();
    const mensaje =
      `¿Sacar la consulta ${id} del listado? No se borra: sigue en la ficha del cliente, en su ` +
      'evento y en la cuenta de pagos.';
    if (!window.confirm(mensaje)) return;
    ocultarConsulta.mutate(id, {
      onSuccess: () => setAviso(`Consulta ${id} sacada del listado.`),
    });
  }

  // HU-12: cada fila abre la consulta para verla y editarla; al guardar o dar de baja se vuelve
  // al listado, arriba de todo, con el aviso de lo que pasó.
  function cerrar(mensaje: string | null) {
    setAbierta(null);
    setAviso(mensaje);
    window.scrollTo({ top: 0 });
  }

  // Al crearla se abre la consulta nueva, para seguir con el seguimiento o, si es social, armar el
  // presupuesto. Al volver de ahí se llega al listado.
  if (creando) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => setCreando(false)}>
          <ArrowLeft /> Volver a las consultas
        </Button>
        <CotizarEvento
          personal={{
            onCreada: (id) => {
              setCreando(false);
              setAviso(`Consulta ${id} creada.`);
              setAbierta(id);
              window.scrollTo({ top: 0 });
            },
          }}
        />
      </div>
    );
  }

  if (abierta !== null) {
    return (
      <EditarConsulta
        key={abierta}
        id={abierta}
        onVolver={() => cerrar(null)}
        onGuardada={(consulta) =>
          cerrar(
            consulta.venceEn
              ? `Consulta ${consulta.id} guardada: queda Estimado hasta el ${fechaCorta(new Date(consulta.venceEn))}.`
              : `Consulta ${consulta.id} guardada: el presupuesto sigue sin armar.`,
          )
        }
        onDadaDeBaja={(consulta) => cerrar(`Consulta ${consulta.id} dada de baja.`)}
      />
    );
  }

  const lista = presupuestos.data ?? [];

  return (
    <div className="space-y-6">
      {aviso && (
        <div className="flex items-start justify-between gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
          <p className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" /> {aviso}
          </p>
          <button type="button" aria-label="Cerrar el aviso" onClick={() => setAviso(null)}>
            <X className="size-4" />
          </button>
        </div>
      )}
      {ocultarConsulta.isError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {ocultarConsulta.error instanceof ErrorApiCliente
            ? ocultarConsulta.error.message
            : 'No se pudo sacar la consulta del listado.'}
        </p>
      )}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { valor: undefined, texto: 'Todos' },
            ...ESTADOS.map((e) => ({ valor: e.valor, texto: e.valor })),
          ].map(({ valor, texto }) => (
            <button
              key={texto}
              type="button"
              onClick={() => setEstado(valor)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors',
                estado === valor ? 'border-bordo bg-bordo text-crema' : 'border-border bg-card',
              )}
            >
              <IconoEstado estado={valor} />
              {texto}
            </button>
          ))}
          <Button
            className="ml-auto"
            onClick={() => {
              setAviso(null);
              setCreando(true);
              window.scrollTo({ top: 0 });
            }}
          >
            <Plus /> Nueva consulta
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="filtro-cliente" className="dark:text-dorado-texto">
              Cliente
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="filtro-cliente"
                className="bg-card pl-8"
                placeholder="Nombre, apellido, correo o etiqueta"
                value={textoCliente}
                onChange={(e) => setTextoCliente(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filtro-desde" className="dark:text-dorado-texto">
              Evento desde
            </Label>
            <SelectorFecha
              id="filtro-desde"
              className="bg-card"
              value={desde}
              onChange={setDesde}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="filtro-hasta" className="dark:text-dorado-texto">
              Evento hasta
            </Label>
            <SelectorFecha
              id="filtro-hasta"
              className="bg-card"
              value={hasta}
              diaMinimo={desde || undefined}
              onChange={setHasta}
            />
          </div>
          <Button variant="outline" onClick={limpiarFiltros} disabled={!hayFiltros}>
            Limpiar filtros
          </Button>
        </div>
        {rangoInvalido && (
          <p className="text-sm text-destructive">
            La fecha hasta no puede ser anterior a la fecha desde.
          </p>
        )}
      </div>

      {presupuestos.isLoading && <Cargando texto="Cargando las consultas…" />}
      {presupuestos.isError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          No se pudieron cargar las consultas.
        </p>
      )}

      {presupuestos.data && lista.length === 0 && (
        <div className="rounded-xl border border-dashed bg-card px-6 py-12 text-center">
          <FileText className="mx-auto size-8 text-dorado" />
          {hayFiltros ? (
            <>
              <p className="mt-3 font-medium">Ninguna consulta cumple los filtros</p>
              <p className="text-sm text-muted-foreground">
                Probá con otro estado, cliente o rango de fechas.
              </p>
              <Button variant="outline" size="sm" className="mt-4" onClick={limpiarFiltros}>
                Limpiar filtros
              </Button>
            </>
          ) : (
            <>
              <p className="mt-3 font-medium">Todavía no hay consultas</p>
              <p className="text-sm text-muted-foreground">
                Aparecen acá cuando un cliente pide un presupuesto desde la landing.
              </p>
            </>
          )}
        </div>
      )}

      {lista.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <p className="text-base text-foreground">
              <span className="text-xl font-bold text-bordo">
                {lista.length} {lista.length === 1 ? 'consulta' : 'consultas'}
              </span>{' '}
              · de la más reciente a la más antigua
            </p>
            <p className="flex items-center gap-3">
              {(['Corporativo', 'Social'] as const).map((tipo) => (
                <span key={tipo} className="inline-flex items-center gap-1.5">
                  <span className={cn('size-2.5 rounded-full', COLORES_TIPO_EVENTO[tipo].punto)} />
                  {tipo}
                </span>
              ))}
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-border">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-3 font-medium">Nº</th>
                  <th className="px-3 py-3 font-medium">Cliente</th>
                  <th className="px-3 py-3 font-medium">Tipo</th>
                  <th className="px-3 py-3 font-medium">Salón</th>
                  <th className="px-3 py-3 font-medium">Evento</th>
                  <th className="px-3 py-3 font-medium">Vigencia</th>
                  <th className="px-3 py-3 text-right font-medium">Total</th>
                  <th className="w-40 px-3 py-3 font-medium">Estado</th>
                  <th className="w-12 px-3 py-3">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {lista.map((presupuesto) => {
                  const expirado = presupuesto.estado === 'Expirado';
                  // ADR 0008: consulta social que el personal todavía no armó.
                  const sinArmar = presupuesto.venceEn === null;
                  const importes = desglosarIva(presupuesto.total);
                  // Recién entrada: nadie le avisó todavía al cliente que se recibió.
                  const nueva = esConsultaNueva(presupuesto);
                  return (
                    <tr
                      key={presupuesto.id}
                      onClick={() => setAbierta(presupuesto.id)}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-muted/60',
                        expirado && 'bg-estado-expirado-fondo/50',
                        nueva && 'bg-destructive/5',
                      )}
                    >
                      <td
                        className={cn(
                          'border-l-4 px-3 py-3',
                          COLORES_TIPO_EVENTO[presupuesto.tipo].borde,
                        )}
                      >
                        <button
                          type="button"
                          className="font-medium text-bordo underline-offset-2 hover:underline"
                          aria-label={`Ver la consulta ${presupuesto.id}`}
                        >
                          {presupuesto.id}
                        </button>
                        {nueva && (
                          <span className="mt-1 block w-fit rounded-full bg-destructive px-2 py-0.5 text-[0.65rem] font-bold tracking-wide text-white uppercase">
                            Nuevo
                          </span>
                        )}
                      </td>
                      <td className="max-w-[10rem] px-3 py-3">
                        <p className="truncate font-medium">
                          {nombreCompleto(presupuesto.cliente)}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {presupuesto.cliente.correo}
                        </p>
                        <EtiquetaCliente etiqueta={presupuesto.cliente.etiqueta} className="mt-1" />
                      </td>
                      <td className="max-w-[11rem] px-3 py-3">
                        <BadgeTipoEvento evento={presupuesto} />
                      </td>
                      <td className="px-3 py-3">
                        {presupuesto.salones.length > 0 ? (
                          nombresDeSalones(presupuesto.salones)
                        ) : (
                          <span className="text-muted-foreground italic">A definir</span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {fechaCorta(fechaLocal(presupuesto.fechaEvento))}
                        {/* HU-50: un evento de varios días muestra hasta cuándo dura. */}
                        {presupuesto.fechaFinEvento !== presupuesto.fechaEvento && (
                          <span className="block text-xs text-muted-foreground">
                            al {fechaCorta(fechaLocal(presupuesto.fechaFinEvento))} ·{' '}
                            {textoDeDias(presupuesto.fechaEvento, presupuesto.fechaFinEvento)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <p>
                          <span className="text-xs text-muted-foreground">Emitida </span>
                          {fechaCompacta(new Date(presupuesto.fechaEmision))}
                        </p>
                        <p>
                          {presupuesto.venceEn ? (
                            <>
                              <span className="text-xs text-muted-foreground">Vence </span>
                              {fechaCompacta(new Date(presupuesto.venceEn))}
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">Sin armar</span>
                          )}
                        </p>
                      </td>
                      {sinArmar ? (
                        <td className="px-3 py-3 text-center text-xs text-muted-foreground italic">
                          Por armar
                        </td>
                      ) : (
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <p className="font-medium">{formatearPesos(importes.total)}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatearPesos(importes.subtotal)} sin IVA
                          </p>
                        </td>
                      )}
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                            claseDeEstado(presupuesto.estado),
                          )}
                        >
                          <IconoEstado estado={presupuesto.estado} />
                          {presupuesto.estado}
                        </span>
                        {expirado && (
                          <p className="mt-1 flex items-start gap-1 text-xs font-medium text-estado-expirado-texto">
                            <AlertTriangle className="mt-px size-3 shrink-0" />
                            Presupuesto vencido
                          </p>
                        )}
                        {presupuesto.cambioTrasEnvioEn && (
                          <p className="mt-1 flex items-start gap-1 text-xs font-medium text-estado-expirado-texto">
                            <RefreshCw className="mt-px size-3 shrink-0" />
                            Cambió el precio: reenviar PDF
                          </p>
                        )}
                        {/* Franco, 10/12/2026: cambió el catálogo y quedó con los precios
                            anteriores; en la consulta se elige recalcular o mantenerlos. */}
                        {presupuesto.preciosDesactualizadosEn && (
                          <p className="mt-1 flex items-start gap-1 text-xs font-medium text-amber-800">
                            <RefreshCw className="mt-px size-3 shrink-0" />
                            Precios anteriores: revisar
                          </p>
                        )}
                        <p className="mt-1.5 flex items-center gap-2">
                          <IconoSeguimiento
                            Icono={MessageCircle}
                            hecho={presupuesto.avisoRecepcionEn}
                            texto="Aviso al cliente"
                          />
                          <IconoSeguimiento
                            Icono={FileCheck}
                            hecho={presupuesto.envioFormalEn}
                            texto="Presupuesto enviado"
                          />
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right">
                        {presupuesto.estado === 'Cancelado' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            aria-label={`Sacar la consulta ${presupuesto.id} del listado`}
                            title="Sacar del listado"
                            disabled={ocultarConsulta.isPending}
                            onClick={(evento) => ocultar(evento, presupuesto.id)}
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
