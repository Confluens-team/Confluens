import {
  esquemaActualizarConfiguracionPrecios,
  hoyEnZonaEventos,
  MAXIMO_TRAMOS_INCREMENTO,
  porcentajeDelDia,
  sumarDias,
  type TramoIncremento,
} from '@confluens/shared';
import { Plus, TrendingUp, X } from 'lucide-react';
import { useState } from 'react';

import { SelectorFecha } from '@/components/SelectorFechaHora';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { VentanaFormulario } from '@/components/VentanaFormulario';
import {
  useConfiguracionPrecios,
  useGuardarConfiguracionPrecios,
} from '@/hooks/use-configuracion-precios';
import { useServicios } from '@/hooks/use-servicios';
import { ErrorApiCliente } from '@/lib/api';
import { formatearFechaNumerica } from '@/lib/formato';

// RN-10 / RN-13 (HU-34): el porcentaje de incremento mensual, en tramos consecutivos. Con él se
// proyectan a la fecha del evento los precios del salón y de los servicios propios en el cotizador y
// en los presupuestos; los tercerizados no, y un servicio con porcentaje propio usa el suyo. Al
// guardar se recalculan los presupuestos Estimado de eventos EnConsulta, sin reiniciar su vigencia
// (HU-54).
export function IncrementoMensual() {
  const configuracion = useConfiguracionPrecios();
  const [abierto, setAbierto] = useState(false);
  if (configuracion.isLoading) return null;
  if (configuracion.isError || !configuracion.data) {
    return (
      <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
        No se pudo cargar el incremento mensual.
      </p>
    );
  }
  const { tramos } = configuracion.data;
  const vigente = porcentajeDelDia(tramos, hoyEnZonaEventos());
  return (
    <>
      <Button variant="outline" onClick={() => setAbierto(true)}>
        <TrendingUp /> Incremento mensual: {Number(vigente)}%
        {tramos.length > 1 && (
          <span className="text-muted-foreground">· {tramos.length} tramos</span>
        )}
      </Button>
      <VentanaFormulario
        abierto={abierto}
        onCambiarAbierto={setAbierto}
        titulo="Incremento mensual de precios"
        descripcion="Los precios del salón y de los servicios propios se proyectan a la fecha del evento: cada tramo suma su porcentaje el día que empieza y ese mismo día de cada mes. Si un tramo empieza hoy, los precios de lista suben al guardar; si empezó antes, el primer aumento es el del mes siguiente. Los tercerizados no se proyectan y un servicio con porcentaje propio usa el suyo. Al guardar, los presupuestos en consulta todavía sin seña cuyo precio cambia quedan con los precios anteriores y avisados: en cada consulta elegís si los recalculás o los mantenés. Los confirmados y los vencidos no cambian."
      >
        {/* La key reinicia el formulario con lo guardado cada vez que se abre la ventana. */}
        <Formulario key={String(abierto)} guardados={tramos} onGuardado={() => setAbierto(false)} />
      </VentanaFormulario>
    </>
  );
}

// Un tramo mientras se edita. El inicio de cada uno, salvo el primero, lo completa el sistema: es el
// día siguiente al fin del anterior (RN-10).
interface TramoEditable {
  clave: number;
  desde: string;
  hasta: string;
  porcentaje: string;
}

const conComa = (porcentaje: string) => String(Number(porcentaje));
const comoPorcentaje = (texto: string) => texto.trim().replace(',', '.');

// Los inicios encadenados: cada tramo empieza el día siguiente al fin del anterior.
function encadenar(tramos: TramoEditable[]): TramoEditable[] {
  return tramos.map((tramo, i) => {
    if (i === 0) return tramo;
    const fin = tramos[i - 1]!.hasta;
    return { ...tramo, desde: fin ? (sumarDias(fin, 1) ?? '') : '' };
  });
}

// RN-10: si el fin nuevo de un tramo cae en o después del fin del siguiente, se rechaza hasta
// ajustar o borrar ese tramo. Devuelve el aviso por posición.
function avisosDeTramos(tramos: TramoEditable[]): Map<number, string> {
  const avisos = new Map<number, string>();
  tramos.forEach((tramo, i) => {
    const ultimo = i === tramos.length - 1;
    if (!ultimo && !tramo.hasta) avisos.set(i, 'Indicá hasta cuándo va este tramo.');
    else if (tramo.hasta && tramo.desde && tramo.hasta < tramo.desde) {
      avisos.set(
        i - 1 >= 0 ? i - 1 : i,
        i > 0
          ? `El fin cae después del fin del tramo ${i + 1}: ajustalo o borrá ese tramo.`
          : 'El fin no puede ser anterior al inicio.',
      );
    }
    const numero = Number(comoPorcentaje(tramo.porcentaje));
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(comoPorcentaje(tramo.porcentaje)) || numero > 100) {
      avisos.set(i, 'Ingresá un porcentaje entre 0 y 100, con hasta dos decimales.');
    }
  });
  return avisos;
}

function Formulario({
  guardados,
  onGuardado,
}: {
  guardados: TramoIncremento[];
  onGuardado: () => void;
}) {
  const guardar = useGuardarConfiguracionPrecios();
  const servicios = useServicios();
  const [tramos, setTramos] = useState<TramoEditable[]>(() =>
    guardados.map((t, i) => ({
      clave: i,
      desde: t.desde,
      hasta: t.hasta ?? '',
      porcentaje: conComa(t.porcentaje),
    })),
  );
  // RN-10: al cambiar el general, en cada servicio con porcentaje propio se elige si lo conserva o
  // pasa al general. Por defecto lo conserva.
  const [alGeneral, setAlGeneral] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const avisos = avisosDeTramos(tramos);
  const firma = (lista: { desde: string; hasta: string | null; porcentaje: string }[]) =>
    JSON.stringify(
      lista.map((t) => [t.desde, t.hasta || null, Number(comoPorcentaje(t.porcentaje))]),
    );
  const cambioElGeneral = firma(tramos) !== firma(guardados);
  const conPropio = (servicios.data ?? []).filter((s) => s.porcentajeIncremento !== null);

  function cambiar(indice: number, cambio: Partial<TramoEditable>) {
    setTramos((anteriores) =>
      encadenar(anteriores.map((t, i) => (i === indice ? { ...t, ...cambio } : t))),
    );
  }

  // «+»: el tramo nuevo va al final. El que era el último necesita un fin, que se carga en su fila;
  // el inicio del nuevo se completa solo.
  function agregar() {
    setTramos((anteriores) => {
      const ultimo = anteriores[anteriores.length - 1]!;
      return encadenar([
        ...anteriores,
        { clave: Date.now(), desde: '', hasta: '', porcentaje: ultimo.porcentaje },
      ]);
    });
  }

  function quitar(indice: number) {
    setTramos((anteriores) => {
      const siguientes = anteriores.filter((_, i) => i !== indice);
      // El último nunca tiene fin, así no queda un período sin porcentaje.
      const ultimo = siguientes.length - 1;
      return encadenar(siguientes.map((t, i) => (i === ultimo ? { ...t, hasta: '' } : t)));
    });
  }

  function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    if (avisos.size > 0) {
      setError('Revisá los tramos marcados.');
      return;
    }
    const resultado = esquemaActualizarConfiguracionPrecios.safeParse({
      tramos: tramos.map((t, i) => ({
        desde: t.desde,
        hasta: i === tramos.length - 1 ? null : t.hasta,
        porcentaje: comoPorcentaje(t.porcentaje),
      })),
      serviciosAlGeneral: [...alGeneral],
    });
    if (!resultado.success) {
      setError(resultado.error.issues[0]?.message ?? 'Los tramos no son válidos');
      return;
    }
    setError(null);
    guardar.mutate(resultado.data, { onSuccess: onGuardado });
  }

  return (
    <form onSubmit={manejarEnvio} className="space-y-4">
      <ol className="space-y-3">
        {tramos.map((tramo, i) => {
          const ultimo = i === tramos.length - 1;
          return (
            <li key={tramo.clave} className="rounded-lg border border-border p-3">
              <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_7rem_auto]">
                <div className="space-y-1.5">
                  <Label htmlFor={`tramo-desde-${i}`}>Desde</Label>
                  {i === 0 ? (
                    <SelectorFecha
                      id={`tramo-desde-${i}`}
                      value={tramo.desde}
                      onChange={(desde) => cambiar(i, { desde })}
                    />
                  ) : (
                    <p id={`tramo-desde-${i}`} className="flex h-9 items-center text-sm">
                      {tramo.desde ? formatearFechaNumerica(tramo.desde) : '—'}
                      <span className="ml-2 text-xs text-muted-foreground">(automático)</span>
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`tramo-hasta-${i}`}>Hasta</Label>
                  {ultimo ? (
                    <p id={`tramo-hasta-${i}`} className="flex h-9 items-center text-sm">
                      Sin fin
                    </p>
                  ) : (
                    <SelectorFecha
                      id={`tramo-hasta-${i}`}
                      value={tramo.hasta}
                      diaMinimo={tramo.desde || undefined}
                      onChange={(hasta) => cambiar(i, { hasta })}
                    />
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`tramo-porcentaje-${i}`}>Por mes</Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id={`tramo-porcentaje-${i}`}
                      inputMode="decimal"
                      className="w-20"
                      value={tramo.porcentaje}
                      aria-invalid={avisos.has(i)}
                      onChange={(e) => cambiar(i, { porcentaje: e.target.value })}
                    />
                    <span className="text-sm text-muted-foreground">%</span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Quitar el tramo ${i + 1}`}
                  disabled={tramos.length === 1}
                  onClick={() => quitar(i)}
                >
                  <X />
                </Button>
              </div>
              {avisos.get(i) && <p className="mt-2 text-xs text-destructive">{avisos.get(i)}</p>}
            </li>
          );
        })}
      </ol>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={tramos.length >= MAXIMO_TRAMOS_INCREMENTO}
        onClick={agregar}
      >
        <Plus /> Agregar tramo
      </Button>

      {/* RN-10: al cambiar el general, se elige en cada servicio con porcentaje propio si lo conserva
          o pasa al general. */}
      {cambioElGeneral && conPropio.length > 0 && (
        <fieldset className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
          <legend className="sr-only">Servicios con porcentaje propio</legend>
          <p className="font-medium">
            {conPropio.length === 1
              ? 'Este servicio tiene su propio porcentaje:'
              : 'Estos servicios tienen su propio porcentaje:'}
          </p>
          <ul className="space-y-1.5">
            {conPropio.map((servicio) => {
              const pasa = alGeneral.has(servicio.id);
              return (
                <li key={servicio.id} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1">
                    {servicio.nombre} · {Number(servicio.porcentajeIncremento)}%
                  </span>
                  <div className="flex gap-1" role="group" aria-label={servicio.nombre}>
                    {[
                      { valor: false, texto: 'Conservarlo' },
                      { valor: true, texto: 'Pasar al general' },
                    ].map(({ valor, texto }) => (
                      <Button
                        key={texto}
                        type="button"
                        size="sm"
                        variant={pasa === valor ? 'default' : 'outline'}
                        aria-pressed={pasa === valor}
                        onClick={() =>
                          setAlGeneral((anteriores) => {
                            const siguientes = new Set(anteriores);
                            if (valor) siguientes.add(servicio.id);
                            else siguientes.delete(servicio.id);
                            return siguientes;
                          })
                        }
                      >
                        {texto}
                      </Button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </fieldset>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      {guardar.isError && (
        <p className="text-sm text-destructive">
          {guardar.error instanceof ErrorApiCliente
            ? guardar.error.message
            : 'No se pudieron guardar los tramos.'}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={guardar.isPending || !cambioElGeneral}>
          {guardar.isPending ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  );
}
