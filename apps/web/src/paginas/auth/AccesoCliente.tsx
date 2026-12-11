import {
  type CodigoPais,
  esquemaCredenciales,
  esquemaRegistroCliente,
  PAIS_POR_DEFECTO,
  type Credenciales,
  type RegistroCliente,
  type Sesion,
} from '@confluens/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { forwardRef, useState } from 'react';
import { type Resolver, useForm, useWatch } from 'react-hook-form';

import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { InputContrasena } from '@/components/InputContrasena';
import { SelectorPais } from '@/components/SelectorPais';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useIniciarSesion, useRegistrarCliente } from '@/hooks/use-sesion';
import { ErrorApiCliente } from '@/lib/api';
import { ayudaDelCelular, telefonoInternacional } from '@/lib/paises';
import { FOTOS } from '@/lib/fotos';
import { ariaDeCampo, idDeError } from '@/lib/campo-accesible';
import { type DocumentoLegal, VentanaLegal } from '@/paginas/legales/VentanaLegal';
import { cn } from '@/lib/utils';

type Modo = 'registro' | 'ingreso';

function Campo({
  id,
  etiqueta,
  error,
  children,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {/* AC4: el id lo referencia el aria-describedby del input y role="alert" hace que el
          lector de pantalla lo anuncie al aparecer. */}
      {error && (
        <p id={idDeError(id)} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// Casilla de aceptación con su texto al lado y el error debajo, accesible igual que Campo. Con
// forwardRef porque register() de react-hook-form le pasa la ref del input.
const Casilla = forwardRef<
  HTMLInputElement,
  { id: string; error?: string; children: React.ReactNode } & Omit<
    React.ComponentProps<'input'>,
    'type' | 'id' | 'children' | 'ref'
  >
>(function Casilla({ id, error, children, ...input }, ref) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-2">
        <input
          id={id}
          ref={ref}
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 accent-bordo"
          {...ariaDeCampo(id, error)}
          {...input}
        />
        <label htmlFor={id} className="leading-snug">
          {children}
        </label>
      </div>
      {error && (
        <p id={idDeError(id)} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
});

function mensajeDeError(error: unknown, porDefecto: string) {
  return error instanceof ErrorApiCliente ? error.message : porDefecto;
}

// El cliente elige el país en el selector y escribe solo el número nacional: el código del país
// lo agrega el sistema. A la API viaja el celular ya en formato internacional, con
// el mismo contrato de siempre (esquemaRegistroCliente lo vuelve a validar y normalizar).
type CamposRegistro = RegistroCliente & { pais: CodigoPais };

const resolverRegistro: Resolver<CamposRegistro, unknown, RegistroCliente> = (
  { pais, ...valores },
  contexto,
  opciones,
) =>
  zodResolver(esquemaRegistroCliente)(
    { ...valores, telefono: telefonoInternacional(valores.telefono, pais) },
    contexto,
    // pais no es un campo del schema: se saca de la lista de campos a validar.
    { ...opciones, names: opciones.names?.filter((campo) => campo !== 'pais') },
  );

function FormularioRegistro({
  onListo,
  onIrAIngreso,
}: {
  onListo: (sesion: Sesion) => void;
  onIrAIngreso: () => void;
}) {
  const registrar = useRegistrarCliente();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<CamposRegistro, unknown, RegistroCliente>({
    resolver: resolverRegistro,
    defaultValues: { pais: PAIS_POR_DEFECTO },
  });
  const pais = useWatch({ control, name: 'pais' });
  const [documentoLegal, setDocumentoLegal] = useState<DocumentoLegal | null>(null);

  const onSubmit = handleSubmit((datos) => registrar.mutate(datos, { onSuccess: onListo }));
  // 409: ya hay una cuenta con ese email o con ese celular. El mensaje concreto lo da la API; acá
  // solo se decide si vale ofrecer el atajo a iniciar sesión, que en los dos casos sirve.
  const yaTieneCuenta =
    registrar.error instanceof ErrorApiCliente && registrar.error.code === 'CONFLICT';

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo id="reg-nombre" etiqueta="Nombre" error={errors.nombre?.message}>
          <Input
            id="reg-nombre"
            autoComplete="given-name"
            maxLength={30}
            className="h-10"
            {...ariaDeCampo('reg-nombre', errors.nombre?.message)}
            {...register('nombre')}
          />
        </Campo>
        <Campo id="reg-apellido" etiqueta="Apellido" error={errors.apellido?.message}>
          <Input
            id="reg-apellido"
            autoComplete="family-name"
            maxLength={30}
            className="h-10"
            {...ariaDeCampo('reg-apellido', errors.apellido?.message)}
            {...register('apellido')}
          />
        </Campo>
      </div>
      <Campo id="reg-email" etiqueta="Email" error={errors.email?.message}>
        <Input
          id="reg-email"
          type="email"
          autoComplete="email"
          className="h-10"
          {...ariaDeCampo('reg-email', errors.email?.message)}
          {...register('email')}
        />
      </Campo>
      <Campo id="reg-telefono" etiqueta="Celular (WhatsApp)" error={errors.telefono?.message}>
        <div className="flex gap-2">
          <SelectorPais valor={pais} {...register('pais')} />
          <Input
            id="reg-telefono"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="Número de celular"
            className="h-10"
            {...ariaDeCampo('reg-telefono', errors.telefono?.message, 'reg-telefono-ayuda')}
            {...register('telefono')}
          />
        </div>
        <p id="reg-telefono-ayuda" className="text-xs text-muted-foreground">
          {ayudaDelCelular(pais)}
        </p>
      </Campo>
      <Campo id="reg-contrasena" etiqueta="Contraseña" error={errors.contrasena?.message}>
        <InputContrasena
          id="reg-contrasena"
          autoComplete="new-password"
          className="h-10"
          {...ariaDeCampo('reg-contrasena', errors.contrasena?.message)}
          {...register('contrasena')}
        />
      </Campo>

      {/* Ley 25.326: consentimiento expreso y declaración de mayoría de edad. La API también los
          exige (esquemaRegistroCliente). Los textos se abren en una ventana encima del registro,
          así no se pierde lo cargado en el formulario. */}
      <div className="flex flex-col gap-2 text-sm">
        <Casilla
          id="reg-privacidad"
          error={errors.aceptaPrivacidad?.message}
          {...register('aceptaPrivacidad')}
        >
          Leí y acepto los{' '}
          <button
            type="button"
            onClick={() => setDocumentoLegal('terminos')}
            className="font-medium text-bordo underline"
          >
            Términos y condiciones
          </button>{' '}
          y la{' '}
          <button
            type="button"
            onClick={() => setDocumentoLegal('privacidad')}
            className="font-medium text-bordo underline"
          >
            Política de privacidad
          </button>
          , incluida la transferencia de mis datos a los proveedores del sitio.
        </Casilla>
        <Casilla
          id="reg-mayor-de-edad"
          error={errors.mayorDeEdad?.message}
          {...register('mayorDeEdad')}
        >
          Declaro ser mayor de 18 años.
        </Casilla>
      </div>

      {registrar.isError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {mensajeDeError(registrar.error, 'No se pudo crear la cuenta.')}{' '}
          {yaTieneCuenta && (
            <button type="button" className="font-medium underline" onClick={onIrAIngreso}>
              Ingresar
            </button>
          )}
        </p>
      )}

      <Button type="submit" size="lg" className="mt-1 h-11" disabled={registrar.isPending}>
        {registrar.isPending ? 'Creando cuenta…' : 'Crear cuenta y continuar'}
      </Button>
      <VentanaLegal documento={documentoLegal} onCambiarDocumento={setDocumentoLegal} />
    </form>
  );
}

function FormularioIngreso({
  onListo,
  onOlvido,
}: {
  onListo: (sesion: Sesion) => void;
  onOlvido: () => void;
}) {
  const iniciarSesion = useIniciarSesion();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Credenciales>({ resolver: zodResolver(esquemaCredenciales) });

  const onSubmit = handleSubmit((credenciales) =>
    iniciarSesion.mutate(credenciales, { onSuccess: onListo }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <Campo id="ing-email" etiqueta="Email" error={errors.email?.message}>
        <Input
          id="ing-email"
          type="email"
          autoComplete="username"
          className="h-10"
          {...ariaDeCampo('ing-email', errors.email?.message)}
          {...register('email')}
        />
      </Campo>
      <Campo id="ing-contrasena" etiqueta="Contraseña" error={errors.contrasena?.message}>
        <InputContrasena
          id="ing-contrasena"
          autoComplete="current-password"
          className="h-10"
          {...ariaDeCampo('ing-contrasena', errors.contrasena?.message)}
          {...register('contrasena')}
        />
      </Campo>
      <button
        type="button"
        onClick={onOlvido}
        className="-mt-2 self-start text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
      >
        ¿Olvidaste tu contraseña?
      </button>

      {/* Mismo mensaje genérico que devuelve la API (criterio 2 de HU-27). */}
      {iniciarSesion.isError && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {mensajeDeError(iniciarSesion.error, 'No se pudo iniciar sesión.')}
        </p>
      )}

      <Button type="submit" size="lg" className="mt-1 h-11" disabled={iniciarSesion.isPending}>
        {iniciarSesion.isPending ? 'Ingresando…' : 'Ingresar y continuar'}
      </Button>
    </form>
  );
}

// Acceso del Cliente desde la landing: crea la cuenta (email, teléfono y contraseña) o inicia
// sesión con una existente, y al terminar sigue al cotizador con precios.
export function AccesoCliente({
  abierto,
  onCerrar,
  onIngreso,
  onOlvido,
}: {
  abierto: boolean;
  onCerrar: () => void;
  onIngreso: (sesion: Sesion) => void;
  onOlvido: () => void;
}) {
  const [modo, setModo] = useState<Modo>('registro');

  return (
    <Dialog.Root open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-bordo-oscuro/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 grid max-h-[95vh] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-papel shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 md:grid-cols-[1fr_1.15fr]">
          <div className="relative hidden overflow-hidden rounded-l-2xl md:block">
            <img src={FOTOS.emplatado} alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-bordo-oscuro via-bordo-oscuro/50 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-8 text-crema">
              <p className="text-xs font-semibold tracking-[0.3em] text-dorado-claro uppercase">
                Cotizador online
              </p>
              <p className="mt-3 font-display text-2xl leading-snug italic">
                Precios vigentes, salones y gastronomía en un solo lugar.
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex items-start justify-between">
              <Logo />
              <Dialog.Close
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
                aria-label="Cerrar"
              >
                <X className="size-5" />
              </Dialog.Close>
            </div>

            <Dialog.Title className="mt-6 text-2xl font-semibold text-bordo">
              {modo === 'registro' ? 'Creá tu cuenta' : 'Ingresá a tu cuenta'}
            </Dialog.Title>
            <Dialog.Description className="mt-1 text-sm text-muted-foreground">
              {modo === 'registro'
                ? 'Solo te pedimos lo necesario para enviarte el presupuesto.'
                : 'Con el email y la contraseña con los que te registraste.'}
            </Dialog.Description>

            <div className="mt-5 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-medium">
              {(['registro', 'ingreso'] as const).map((opcion) => (
                <button
                  key={opcion}
                  type="button"
                  onClick={() => setModo(opcion)}
                  className={cn(
                    'rounded-md py-2 transition-colors',
                    modo === opcion
                      ? 'bg-card text-bordo shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {opcion === 'registro' ? 'Soy nuevo' : 'Ya tengo cuenta'}
                </button>
              ))}
            </div>

            <div className="mt-6">
              {modo === 'registro' ? (
                <FormularioRegistro onListo={onIngreso} onIrAIngreso={() => setModo('ingreso')} />
              ) : (
                <FormularioIngreso onListo={onIngreso} onOlvido={onOlvido} />
              )}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
