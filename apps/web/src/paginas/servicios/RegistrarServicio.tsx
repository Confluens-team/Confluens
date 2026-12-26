import { esquemaCrearServicio, esquemaModificarServicio, type Servicio } from '@confluens/shared';
import { ArchiveRestore, Ban, ChevronDown, ChevronLeft, Info, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';

import { Cargando } from '@/components/PantallaDeCarga';
import { ErrorApiCliente } from '@/lib/api';
import { InputImporte } from '@/components/InputImporte';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { VentanaFormulario } from '@/components/VentanaFormulario';
import {
  useCambiarEstadoServicio,
  useCrearServicio,
  useModificarServicio,
  useServicios,
} from '@/hooks/use-servicios';
import { cn } from '@/lib/utils';

import { IncrementoMensual } from './IncrementoMensual';

const formateadorPrecio = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const valoresIniciales = {
  nombre: '',
  descripcion: '',
  unidadMedida: '',
  precio: '',
  porPersona: false,
  tercerizado: false,
  // RN-11: se puede pedir continuo en salón (+20%) o en mesas con mozo (+30%).
  admiteModalidad: false,
  // HU-11: un tercerizado puede no tener precio fijo todavía. No viaja: se traduce a precio null.
  aCotizar: false,
  // Solo en la edición: el alta no la pide (la categoría nace en null).
  categoria: '',
  // HU-34 / RN-10: su porcentaje de incremento mensual, que reemplaza al general. Vacío: el general.
  porcentajeIncremento: '',
};

// HU-32 del Sprint 4: al editar, el formulario arranca con los datos del servicio.
function valoresDe(servicio: Servicio): typeof valoresIniciales {
  return {
    nombre: servicio.nombre,
    descripcion: servicio.descripcion,
    unidadMedida: servicio.unidadMedida,
    precio: servicio.precio ?? '',
    porPersona: servicio.porPersona,
    tercerizado: servicio.tercerizado,
    admiteModalidad: servicio.admiteModalidad,
    aCotizar: servicio.precio === null,
    categoria: servicio.categoria ?? '',
    porcentajeIncremento:
      servicio.porcentajeIncremento === null ? '' : String(Number(servicio.porcentajeIncremento)),
  };
}

// Estado del formulario con useState controlado en vez de React Hook Form. El criterio se
// compartía con el filtro de ConsultarSalones.tsx, que ya no existe. El motivo original era que
// los componentes ui/* de shadcn no
// usaban React.forwardRef y RHF.register() no podía engancharles un ref; Input y Textarea ya lo
// usan, así que migrar esto a RHF es posible, pero no hace falta para HU-13/HU-14. Acá además se
// valida el body a mano con esquemaCrearServicio antes de enviarlo, para dar el mismo mensaje de
// error que devolvería el servidor sin esperar el round-trip.
//
// El mismo formulario sirve para el alta y, con `servicio`, para modificarlo (HU-32 del Sprint 4):
// cambian el schema con que se valida, la mutación y que la edición suma la categoría.
function FormularioServicio({
  servicio,
  onGuardado,
}: {
  servicio?: Servicio;
  onGuardado: () => void;
}) {
  const crearServicio = useCrearServicio();
  const modificarServicio = useModificarServicio();
  const guardar = servicio ? modificarServicio : crearServicio;

  const [valores, setValores] = useState(servicio ? valoresDe(servicio) : valoresIniciales);
  const [erroresCampos, setErroresCampos] = useState<Record<string, string>>({});

  function actualizarCampo<K extends keyof typeof valoresIniciales>(
    campo: K,
    valor: (typeof valoresIniciales)[K],
  ) {
    setValores((anteriores) => ({ ...anteriores, [campo]: valor }));
  }

  function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();

    // Se valida con el mismo schema que usa el servidor (packages/shared): si el body no pasa
    // acá, tampoco pasaría la API, así que se evita el request y se muestra el error al toque.
    const { aCotizar, categoria, porcentajeIncremento, ...cuerpo } = valores;
    // Se acepta la coma decimal. Un tercerizado no se proyecta: no lleva porcentaje propio.
    const propio = porcentajeIncremento.trim().replace(',', '.');
    const datos = {
      ...cuerpo,
      precio: aCotizar && cuerpo.tercerizado ? null : cuerpo.precio,
      admiteModalidad: cuerpo.porPersona && cuerpo.admiteModalidad,
      porcentajeIncremento: cuerpo.tercerizado || propio === '' ? null : propio,
    };
    function mostrarErrores(issues: { path: PropertyKey[]; message: string }[]) {
      const errores: Record<string, string> = {};
      for (const issue of issues) errores[String(issue.path[0])] = issue.message;
      setErroresCampos(errores);
    }

    if (servicio) {
      const resultado = esquemaModificarServicio.safeParse({ ...datos, categoria });
      if (!resultado.success) return mostrarErrores(resultado.error.issues);
      setErroresCampos({});
      modificarServicio.mutate(
        { id: servicio.id, datos: resultado.data },
        { onSuccess: onGuardado },
      );
    } else {
      const resultado = esquemaCrearServicio.safeParse(datos);
      if (!resultado.success) return mostrarErrores(resultado.error.issues);
      setErroresCampos({});
      crearServicio.mutate(resultado.data, { onSuccess: onGuardado });
    }
  }

  return (
    <form onSubmit={manejarEnvio} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="nombre">Nombre</Label>
        <Input
          id="nombre"
          value={valores.nombre}
          onChange={(e) => actualizarCampo('nombre', e.target.value)}
        />
        {erroresCampos['nombre'] && (
          <p className="text-sm text-destructive">{erroresCampos['nombre']}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="descripcion">Descripción</Label>
        <Textarea
          id="descripcion"
          value={valores.descripcion}
          onChange={(e) => actualizarCampo('descripcion', e.target.value)}
        />
        {erroresCampos['descripcion'] && (
          <p className="text-sm text-destructive">{erroresCampos['descripcion']}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="unidadMedida">Unidad de medida</Label>
        <Input
          id="unidadMedida"
          placeholder="persona, unidad, etc."
          value={valores.unidadMedida}
          onChange={(e) => actualizarCampo('unidadMedida', e.target.value)}
        />
        {erroresCampos['unidadMedida'] && (
          <p className="text-sm text-destructive">{erroresCampos['unidadMedida']}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="precio">Precio (sin IVA)</Label>
        <InputImporte
          id="precio"
          sinSigno={valores.aCotizar}
          placeholder={valores.aCotizar ? 'A cotizar' : '0.00'}
          disabled={valores.aCotizar}
          value={valores.aCotizar ? '' : valores.precio}
          onChange={(e) => actualizarCampo('precio', e.target.value)}
        />
        {erroresCampos['precio'] && (
          <p className="text-sm text-destructive">{erroresCampos['precio']}</p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id="porPersona"
          checked={valores.porPersona}
          onCheckedChange={(marcado) => actualizarCampo('porPersona', marcado === true)}
        />
        <Label htmlFor="porPersona">Se cobra por persona</Label>
      </div>

      {/* RN-11: el recargo va sobre el precio base por persona, así que solo aplica a esos. */}
      {valores.porPersona && (
        <div className="flex items-center gap-2 pl-6">
          <Checkbox
            id="admiteModalidad"
            checked={valores.admiteModalidad}
            onCheckedChange={(marcado) => actualizarCampo('admiteModalidad', marcado === true)}
          />
          <Label htmlFor="admiteModalidad">
            Admite modalidad: continuo en salón (+20%) o en mesas con mozo (+30%)
          </Label>
        </div>
      )}

      <div className="flex items-center gap-2">
        <Checkbox
          id="tercerizado"
          checked={valores.tercerizado}
          onCheckedChange={(marcado) => {
            actualizarCampo('tercerizado', marcado === true);
            if (marcado !== true) actualizarCampo('aCotizar', false);
          }}
        />
        <Label htmlFor="tercerizado">
          Tercerizado (suma al total, pero no recibe el incremento mensual)
        </Label>
      </div>

      {valores.tercerizado && (
        <div className="flex items-center gap-2 pl-6">
          <Checkbox
            id="aCotizar"
            checked={valores.aCotizar}
            onCheckedChange={(marcado) => actualizarCampo('aCotizar', marcado === true)}
          />
          <Label htmlFor="aCotizar">
            A cotizar (sin precio fijo: en el presupuesto va sin importe y no suma)
          </Label>
        </div>
      )}

      {/* HU-34 / RN-10: un porcentaje propio reemplaza al general (no se suman). */}
      {!valores.tercerizado && (
        <div className="space-y-1.5">
          <Label htmlFor="porcentajeIncremento">
            Incremento mensual propio{' '}
            <span className="font-normal text-muted-foreground">
              (opcional: vacío usa el general)
            </span>
          </Label>
          <div className="flex items-center gap-1.5">
            <Input
              id="porcentajeIncremento"
              inputMode="decimal"
              className="w-24"
              placeholder="General"
              value={valores.porcentajeIncremento}
              aria-invalid={!!erroresCampos['porcentajeIncremento']}
              onChange={(e) => actualizarCampo('porcentajeIncremento', e.target.value)}
            />
            <span className="text-sm text-muted-foreground">% por mes</span>
          </div>
          {erroresCampos['porcentajeIncremento'] && (
            <p className="text-sm text-destructive">{erroresCampos['porcentajeIncremento']}</p>
          )}
        </div>
      )}

      {/* Agrupa el catálogo en la landing. Las del tarifario: Coffee breaks, Desayunos,
          Degustación, Lunch y cocktail, Almuerzo y cena. */}
      {servicio && (
        <div className="space-y-1.5">
          <Label htmlFor="categoria">Categoría</Label>
          <Input
            id="categoria"
            placeholder="Sin categoría"
            maxLength={60}
            value={valores.categoria}
            onChange={(e) => actualizarCampo('categoria', e.target.value)}
          />
          {erroresCampos['categoria'] && (
            <p className="text-sm text-destructive">{erroresCampos['categoria']}</p>
          )}
        </div>
      )}

      {servicio && (
        <p className="text-xs text-muted-foreground">
          Un cambio de precio no afecta los presupuestos ya emitidos: conservan el precio con que se
          armaron.
        </p>
      )}

      {guardar.isError && (
        <p className="text-sm text-destructive">
          {guardar.error instanceof ErrorApiCliente
            ? guardar.error.message
            : servicio
              ? 'No se pudo modificar el servicio.'
              : 'No se pudo registrar el servicio.'}
        </p>
      )}

      <Button type="submit" disabled={guardar.isPending}>
        {guardar.isPending ? 'Guardando…' : servicio ? 'Guardar cambios' : 'Registrar servicio'}
      </Button>
    </form>
  );
}

// El catálogo de servicios. El alta y el incremento mensual se abren desde sus botones, en
// una ventana sobre el listado. Los dados de baja van en su propia lista, a la derecha, para
// reactivarlos (HU-35 del backlog): arranca cerrada y se abre hacia la izquierda, con su título
// siempre en el mismo lugar.
export function RegistrarServicio() {
  const { data: servicios, isLoading, isError } = useServicios(true);
  const activos = servicios?.filter((s) => s.activo) ?? [];
  const dadosDeBaja = servicios?.filter((s) => !s.activo) ?? [];
  const [verDadosDeBaja, setVerDadosDeBaja] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState<Servicio | null>(null);
  const cambiarEstado = useCambiarEstadoServicio();
  // El servicio cuya baja se está confirmando en su fila.
  const [aDarDeBaja, setADarDeBaja] = useState<number | null>(null);

  function cambiar(servicio: Servicio, activo: boolean) {
    cambiarEstado.mutate({ id: servicio.id, activo }, { onSettled: () => setADarDeBaja(null) });
  }

  // La misma fila en las dos listas: cambia la acción (dar de baja o reactivar).
  function filaDe(servicio: Servicio) {
    return (
      <li
        key={servicio.id}
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 p-3 text-sm',
          !servicio.activo && 'text-muted-foreground',
        )}
      >
        <div className="min-w-0 flex-1">
          <p className="font-medium">{servicio.nombre}</p>
          <p className="text-muted-foreground">
            {servicio.descripcion} — {servicio.unidadMedida}
            {servicio.porPersona ? ' (por persona)' : ''}
            {servicio.tercerizado ? ' (tercerizado)' : ''}
          </p>
        </div>
        {aDarDeBaja === servicio.id ? (
          // Qué implica la baja está siempre a la vista, arriba de las listas.
          <div className="flex shrink-0 items-center gap-1.5 text-xs">
            ¿Dar de baja?
            <Button
              variant="destructive"
              size="sm"
              disabled={cambiarEstado.isPending}
              onClick={() => cambiar(servicio, false)}
            >
              Sí
            </Button>
            <Button variant="outline" size="sm" onClick={() => setADarDeBaja(null)}>
              No
            </Button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-2">
            {/* HU-34: el porcentaje propio, para verlo sin abrir el servicio. */}
            {servicio.porcentajeIncremento !== null && (
              <span
                className="rounded-full bg-dorado/15 px-2 py-0.5 text-xs text-foreground/80"
                title="Incremento mensual propio: reemplaza al general"
              >
                +{Number(servicio.porcentajeIncremento)}%/mes
              </span>
            )}
            <span className="font-medium">
              {servicio.precio === null
                ? 'A cotizar'
                : formateadorPrecio.format(Number(servicio.precio))}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Modificar ${servicio.nombre}`}
              title="Modificar"
              onClick={() => setEnEdicion(servicio)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={cambiarEstado.isPending}
              aria-label={
                servicio.activo ? `Dar de baja ${servicio.nombre}` : `Reactivar ${servicio.nombre}`
              }
              title={servicio.activo ? 'Dar de baja' : 'Reactivar'}
              onClick={() => {
                cambiarEstado.reset();
                if (servicio.activo) setADarDeBaja(servicio.id);
                else cambiar(servicio, true);
              }}
            >
              {servicio.activo ? <Ban /> : <ArchiveRestore />}
            </Button>
          </div>
        )}
      </li>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Servicios</h1>
        <p className="text-sm text-muted-foreground">
          Registrá los servicios del catálogo para poder incorporarlos a los presupuestos.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => setAbierto(true)}>
            <Plus /> Nuevo servicio
          </Button>
          <IncrementoMensual />
        </div>
      </div>

      <VentanaFormulario
        abierto={abierto}
        onCambiarAbierto={setAbierto}
        titulo="Nuevo servicio"
        descripcion="El servicio queda en el catálogo y se puede incorporar a los presupuestos."
      >
        {/* La key vacía el formulario cada vez que se abre la ventana. */}
        <FormularioServicio key={String(abierto)} onGuardado={() => setAbierto(false)} />
      </VentanaFormulario>

      <VentanaFormulario
        abierto={enEdicion !== null}
        onCambiarAbierto={(abiertoEdicion) => !abiertoEdicion && setEnEdicion(null)}
        titulo="Modificar servicio"
        descripcion="Si cambiás el precio o el porcentaje propio, las consultas todavía sin seña que tienen este servicio quedan con el precio anterior y avisadas: en cada una elegís si recalculás o mantenés. Los confirmados y los vencidos no cambian."
      >
        {/* Se desmonta al cerrar: cada apertura arranca con los datos guardados del servicio. */}
        {enEdicion && (
          <FormularioServicio
            key={enEdicion.id}
            servicio={enEdicion}
            onGuardado={() => setEnEdicion(null)}
          />
        )}
      </VentanaFormulario>

      {isLoading && <Cargando texto="Cargando…" />}
      {isError && <p className="text-sm text-destructive">No se pudo cargar el catálogo.</p>}
      {cambiarEstado.isError && (
        <p className="text-sm text-destructive">
          {cambiarEstado.error instanceof ErrorApiCliente
            ? cambiarEstado.error.message
            : 'No se pudo cambiar el estado del servicio.'}
        </p>
      )}
      {servicios && (
        <div className="space-y-3">
          <p className="flex items-start gap-2.5 rounded-lg border border-dorado bg-dorado/15 px-4 py-3 text-sm font-medium">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-dorado" />
            Un servicio dado de baja deja de ofrecerse; los presupuestos que ya lo tienen no
            cambian.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="servicios-catalogo-actual" className="text-lg font-medium">
              Catálogo actual
            </h2>
            <h2 id="servicios-dados-de-baja" className="text-lg font-medium">
              <button
                type="button"
                aria-expanded={verDadosDeBaja}
                aria-controls="servicios-lista-dados-de-baja"
                onClick={() => setVerDadosDeBaja((ver) => !ver)}
                className="flex items-center gap-2 rounded-lg border px-3 py-1.5 whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <ChevronDown
                  aria-hidden
                  className={cn('size-5 shrink-0 xl:hidden', verDadosDeBaja && 'rotate-180')}
                />
                <ChevronLeft
                  aria-hidden
                  className={cn('hidden size-5 shrink-0 xl:block', verDadosDeBaja && 'rotate-180')}
                />
                <span>
                  Dados de baja{' '}
                  <span className="text-muted-foreground">({dadosDeBaja.length})</span>
                </span>
              </button>
            </h2>
          </div>
          {/* En pantallas anchas los dados de baja se abren al costado, de derecha a izquierda, y
              cerrados le ceden todo el ancho al catálogo; en las angostas se abren arriba de él,
              junto a su botón. */}
          <div className="flex flex-col xl:flex-row">
            <section aria-labelledby="servicios-catalogo-actual" className="min-w-0 flex-1">
              {activos.length > 0 ? (
                <ul className="divide-y rounded-lg border">{activos.map(filaDe)}</ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {servicios.length === 0
                    ? 'Todavía no hay servicios registrados.'
                    : 'Todos los servicios están dados de baja.'}
                </p>
              )}
            </section>
            <section
              id="servicios-lista-dados-de-baja"
              aria-labelledby="servicios-dados-de-baja"
              className={cn(
                'max-xl:order-first xl:shrink-0 xl:overflow-hidden xl:transition-[width] xl:duration-300 motion-reduce:transition-none',
                verDadosDeBaja ? 'xl:w-[42%]' : 'xl:w-0',
              )}
            >
              {/* El ancho mínimo evita que los textos se reacomoden mientras se abre. */}
              <div hidden={!verDadosDeBaja} className="max-xl:pb-6 xl:min-w-94 xl:pl-6">
                {dadosDeBaja.length > 0 ? (
                  <ul className="divide-y rounded-lg border">{dadosDeBaja.map(filaDe)}</ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No hay servicios dados de baja.</p>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
