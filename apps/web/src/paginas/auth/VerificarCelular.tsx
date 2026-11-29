import {
  type CambiarCelular,
  type CodigoPais,
  esquemaCambiarCelular,
  esquemaVerificarCelular,
  PAIS_POR_DEFECTO,
  type VerificarCelular as DatosVerificarCelular,
} from '@confluens/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useRef, useState } from 'react';
import { Controller, type Resolver, useForm, useWatch } from 'react-hook-form';

import { InputCodigo } from '@/components/InputCodigo';
import { SelectorPais } from '@/components/SelectorPais';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCambiarCelular, usePedirCodigoCelular, useVerificarCelular } from '@/hooks/use-sesion';
import { ErrorApiCliente } from '@/lib/api';
import { telefonoInternacional } from '@/lib/paises';
import { ariaDeCampo, idDeError } from '@/lib/campo-accesible';

import { TarjetaAcceso } from './TarjetaAcceso';

// ADR 0015: después de iniciar sesión o registrarse, el cliente con el celular sin verificar ve solo
// esta pantalla. El código llega por WhatsApp o, si no se puede, por SMS (lo decide Bird). Puede
// pedir otro, corregir el número o salir.

// La misma espera entre reenvíos que Bird usa por defecto: antes, Bird no manda otro.
const ESPERA_REENVIO_SEGUNDOS = 60;

function mensajeDeError(error: unknown, porDefecto: string) {
  return error instanceof ErrorApiCliente && error.code !== 'INTERNAL_ERROR'
    ? error.message
    : porDefecto;
}

function useCuentaRegresiva() {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    if (segundos <= 0) return;
    const id = window.setTimeout(() => setSegundos((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [segundos]);
  return { segundos, reiniciar: () => setSegundos(ESPERA_REENVIO_SEGUNDOS) };
}

type CamposCelular = CambiarCelular & { pais: CodigoPais };

const resolverCelular: Resolver<CamposCelular, unknown, CambiarCelular> = (
  { pais, telefono },
  contexto,
  opciones,
) =>
  zodResolver(esquemaCambiarCelular)(
    { telefono: telefonoInternacional(telefono, pais) },
    contexto,
    { ...opciones, names: opciones.names?.filter((campo) => campo !== 'pais') },
  );

function FormularioCelular({
  onCambiado,
  onCancelar,
}: {
  onCambiado: () => void;
  onCancelar: () => void;
}) {
  const cambiar = useCambiarCelular();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<CamposCelular, unknown, CambiarCelular>({
    resolver: resolverCelular,
    defaultValues: { pais: PAIS_POR_DEFECTO, telefono: '' },
  });
  const pais = useWatch({ control, name: 'pais' });

  const onSubmit = handleSubmit((datos) => cambiar.mutate(datos, { onSuccess: onCambiado }));

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="verif-telefono">Celular (WhatsApp)</Label>
        <div className="flex gap-2">
          <SelectorPais valor={pais} {...register('pais')} />
          <Input
            id="verif-telefono"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder={pais === 'AR' ? '3516167991' : 'Número de celular'}
            className="h-10"
            {...ariaDeCampo('verif-telefono', errors.telefono?.message, 'verif-telefono-ayuda')}
            {...register('telefono')}
          />
        </div>
        <p id="verif-telefono-ayuda" className="text-xs text-muted-foreground">
          {pais === 'AR'
            ? 'Código de área y número, sin 0 ni 15.'
            : 'Número de celular sin el código del país.'}
        </p>
        {errors.telefono && (
          <p id={idDeError('verif-telefono')} role="alert" className="text-xs text-destructive">
            {errors.telefono.message}
          </p>
        )}
      </div>

      {cambiar.isError && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {mensajeDeError(cambiar.error, 'No se pudo cambiar el número. Probá de nuevo.')}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" size="lg" className="h-11 flex-1" disabled={cambiar.isPending}>
          {cambiar.isPending ? 'Guardando…' : 'Guardar y mandar el código'}
        </Button>
        <Button type="button" variant="outline" size="lg" className="h-11" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

export function VerificarCelular({ onSalir }: { onSalir: () => void }) {
  const pedir = usePedirCodigoCelular();
  const verificar = useVerificarCelular();
  const espera = useCuentaRegresiva();
  const [cambiandoNumero, setCambiandoNumero] = useState(false);
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DatosVerificarCelular>({
    resolver: zodResolver(esquemaVerificarCelular),
    defaultValues: { codigo: '' },
  });

  const { mutate: pedirCodigo } = pedir;
  const mandarCodigo = () => {
    verificar.reset();
    reset({ codigo: '' });
    pedirCodigo(undefined, { onSettled: espera.reiniciar });
  };

  // El código se pide solo al entrar, una vez: en modo estricto React monta dos veces en desarrollo,
  // y cada código cuesta.
  const pedido = useRef(false);
  useEffect(() => {
    if (pedido.current) return;
    pedido.current = true;
    mandarCodigo();
    // mandarCodigo cambia en cada render; el efecto es solo del montaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = handleSubmit((datos) => verificar.mutate(datos));

  // Bird no acepta el número (422 sobre el teléfono): la salida es corregirlo.
  const numeroRechazado =
    pedir.error instanceof ErrorApiCliente && pedir.error.code === 'BUSINESS_RULE_VIOLATION';

  if (cambiandoNumero) {
    return (
      <TarjetaAcceso
        titulo="Corregí tu celular"
        descripcion="Es el número con el que te contactamos por WhatsApp. Te mandamos un código nuevo."
        onVolver={onSalir}
        textoVolver="Salir"
      >
        <FormularioCelular
          onCambiado={() => {
            setCambiandoNumero(false);
            mandarCodigo();
          }}
          onCancelar={() => setCambiandoNumero(false)}
        />
      </TarjetaAcceso>
    );
  }

  return (
    <TarjetaAcceso
      titulo="Verificá tu celular"
      descripcion="Para seguir, confirmá que el celular es tuyo. Es por única vez."
      onVolver={onSalir}
      textoVolver="Salir"
    >
      <div aria-live="polite" className="mb-4 text-sm">
        {pedir.isPending && <p className="text-muted-foreground">Mandando el código…</p>}
        {pedir.isSuccess && (
          <p>
            Te mandamos un código de 6 dígitos por WhatsApp al{' '}
            <span className="font-medium whitespace-nowrap">{pedir.data.celular}</span>. Si no tenés
            WhatsApp, te llega por SMS.
          </p>
        )}
        {pedir.isError && (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-destructive">
            {mensajeDeError(pedir.error, 'No pudimos mandar el código. Probá de nuevo en un rato.')}
          </p>
        )}
      </div>

      {!numeroRechazado && (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <Label id="verif-codigo-etiqueta" htmlFor="verif-codigo">
              Código
            </Label>
            <Controller
              control={control}
              name="codigo"
              render={({ field }) => (
                <InputCodigo
                  id="verif-codigo"
                  etiquetaId="verif-codigo-etiqueta"
                  valor={field.value}
                  onChange={(codigo) => {
                    field.onChange(codigo);
                    if (verificar.isError) verificar.reset();
                  }}
                  // Con la última celda completa se verifica solo, sin tocar el botón.
                  onCompleto={() => onSubmit()}
                  invalido={!!errors.codigo || verificar.isError}
                  describedBy={errors.codigo ? idDeError('verif-codigo') : undefined}
                  deshabilitado={verificar.isPending}
                />
              )}
            />
            {errors.codigo && (
              <p id={idDeError('verif-codigo')} role="alert" className="text-xs text-destructive">
                {errors.codigo.message}
              </p>
            )}
          </div>

          {verificar.isError && (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {mensajeDeError(verificar.error, 'No se pudo verificar el código. Probá de nuevo.')}
            </p>
          )}

          <Button type="submit" size="lg" className="h-11" disabled={verificar.isPending}>
            {verificar.isPending ? 'Verificando…' : 'Verificar'}
          </Button>
        </form>
      )}

      <div className="mt-4 flex flex-col items-start gap-2 text-sm">
        {!numeroRechazado && (
          <button
            type="button"
            onClick={mandarCodigo}
            disabled={espera.segundos > 0 || pedir.isPending}
            className="underline underline-offset-2 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60"
          >
            {espera.segundos > 0
              ? `Pedir otro código (en ${espera.segundos} s)`
              : 'Pedir otro código'}
          </button>
        )}
        <button
          type="button"
          onClick={() => setCambiandoNumero(true)}
          className="underline underline-offset-2"
        >
          ¿El número está mal? Corregilo
        </button>
      </div>
    </TarjetaAcceso>
  );
}
