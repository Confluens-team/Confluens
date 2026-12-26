import { esquemaCambiarMiContrasena } from '@confluens/shared';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { useState } from 'react';

import { InputContrasena } from '@/components/InputContrasena';
import { Button } from '@/components/ui/button';
import { useCambiarMiContrasena, useVerificarMiContrasena } from '@/hooks/use-sesion';
import { ErrorApiCliente } from '@/lib/api';

const esquemaActual = esquemaCambiarMiContrasena.pick({ actual: true });
const esquemaNueva = esquemaCambiarMiContrasena.pick({ nueva: true });

const ID_MENSAJE = 'mi-contrasena-mensaje';
const CLASE_FORMULARIO = 'flex w-full flex-wrap items-start gap-2 lg:ml-4 lg:w-auto';

function mensajeDe(error: unknown, porDefecto: string) {
  return error instanceof ErrorApiCliente ? error.message : porDefecto;
}

// Campo sin etiqueta a la vista: el nombre va adentro (y en aria-label) para que quede a la misma
// altura que el botón que lo abre. Los mensajes van debajo, en Mensaje.
function Campo({
  id,
  etiqueta,
  autoComplete,
  valor,
  conError,
  enfocar,
  onCambiar,
}: {
  id: string;
  etiqueta: string;
  autoComplete: string;
  valor: string;
  conError: boolean;
  enfocar?: boolean;
  onCambiar: (valor: string) => void;
}) {
  return (
    <InputContrasena
      id={id}
      aria-label={etiqueta}
      placeholder={etiqueta}
      autoComplete={autoComplete}
      autoFocus={enfocar}
      value={valor}
      aria-invalid={conError}
      aria-describedby={ID_MENSAJE}
      onChange={(e) => onCambiar(e.target.value)}
    />
  );
}

// Un solo renglón debajo de los campos: la indicación del paso o, si algo falló, el error.
function Mensaje({ error, children }: { error: string | undefined; children: React.ReactNode }) {
  return error ? (
    <p id={ID_MENSAJE} role="alert" className="text-sm text-destructive">
      {error}
    </p>
  ) : (
    <p id={ID_MENSAJE} className="text-sm text-muted-foreground">
      {children}
    </p>
  );
}

// Paso 1: la contraseña actual. Recién cuando la API la da por buena se pasa a elegir la nueva.
function PasoActual({
  errorInicial,
  onVerificada,
  onCancelar,
}: {
  errorInicial: string | undefined;
  onVerificada: (actual: string) => void;
  onCancelar: () => void;
}) {
  const verificar = useVerificarMiContrasena();
  const [actual, setActual] = useState('');
  const [error, setError] = useState(errorInicial);

  function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    const resultado = esquemaActual.safeParse({ actual });
    setError(resultado.error?.issues[0]?.message);
    if (!resultado.success) return;
    verificar.mutate(resultado.data, {
      onSuccess: () => onVerificada(actual),
      onError: (e) => setError(mensajeDe(e, 'No se pudo comprobar la contraseña.')),
    });
  }

  return (
    <form onSubmit={manejarEnvio} className={CLASE_FORMULARIO} noValidate>
      <div className="w-full space-y-2 sm:w-72">
        <Campo
          id="mi-contrasena-actual"
          etiqueta="Contraseña actual"
          autoComplete="current-password"
          valor={actual}
          conError={!!error}
          enfocar
          onCambiar={setActual}
        />
        <Mensaje error={error}>Ingresá tu contraseña actual para poder cambiarla.</Mensaje>
      </div>
      <Button type="submit" disabled={verificar.isPending}>
        {verificar.isPending ? 'Comprobando…' : 'Continuar'}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancelar}>
        Cancelar
      </Button>
    </form>
  );
}

// Paso 2: la nueva dos veces, para no dejarla mal tipeada. La actual ya se ingresó en el paso 1 y no
// se vuelve a pedir, pero viaja igual: la API la controla otra vez al guardar.
function PasoNueva({
  actual,
  onGuardada,
  onActualRechazada,
  onCancelar,
}: {
  actual: string;
  onGuardada: () => void;
  onActualRechazada: (mensaje: string) => void;
  onCancelar: () => void;
}) {
  const cambiar = useCambiarMiContrasena();
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState<{ campo?: 'nueva' | 'repetida'; mensaje: string }>();

  function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    const resultado = esquemaNueva.safeParse({ nueva });
    if (!resultado.success) {
      setError({ campo: 'nueva', mensaje: resultado.error.issues[0]!.message });
      return;
    }
    if (nueva !== repetida) {
      setError({ campo: 'repetida', mensaje: 'Las dos contraseñas nuevas no coinciden' });
      return;
    }
    setError(undefined);
    cambiar.mutate(
      { actual, nueva },
      {
        onSuccess: onGuardada,
        onError: (e) => {
          // 422: la contraseña cambió desde otro lado entre los dos pasos. Se vuelve a pedir la actual.
          if (e instanceof ErrorApiCliente && e.code === 'BUSINESS_RULE_VIOLATION') {
            onActualRechazada(e.message);
          } else {
            setError({ mensaje: mensajeDe(e, 'No se pudo cambiar la contraseña.') });
          }
        },
      },
    );
  }

  return (
    <form onSubmit={manejarEnvio} className={CLASE_FORMULARIO} noValidate>
      <div className="w-full space-y-2 sm:w-72">
        <Campo
          id="mi-contrasena-nueva"
          etiqueta="Contraseña nueva"
          autoComplete="new-password"
          valor={nueva}
          conError={error?.campo === 'nueva'}
          enfocar
          onCambiar={setNueva}
        />
        <Campo
          id="mi-contrasena-repetida"
          etiqueta="Repetí la contraseña nueva"
          autoComplete="new-password"
          valor={repetida}
          conError={error?.campo === 'repetida'}
          onCambiar={setRepetida}
        />
        <Mensaje error={error?.mensaje}>
          Al menos 8 caracteres, y no una contraseña común. Se cierran tus sesiones abiertas en
          otros dispositivos.
        </Mensaje>
      </div>
      <Button type="submit" disabled={cambiar.isPending}>
        {cambiar.isPending ? 'Guardando…' : 'Guardar'}
      </Button>
      <Button type="button" variant="ghost" onClick={onCancelar}>
        Cancelar
      </Button>
    </form>
  );
}

// HU-30 del backlog: cada usuario cambia su contraseña desde Mi cuenta, con la actual (PO,
// 06/11/2026). Es opcional, así que queda como un botón chico (PO, 07/11/2026) que abre el campo a su
// derecha, sin ventana (Juani, 26/12/2026). Al cambiarla se cierran las demás sesiones abiertas; esta
// sigue.
export function BotonCambiarMiContrasena() {
  const [abierto, setAbierto] = useState(false);
  const [cambiada, setCambiada] = useState(false);
  // La actual ya comprobada, solo en memoria y mientras el formulario está abierto. null: paso 1.
  const [actual, setActual] = useState<string | null>(null);
  const [rechazo, setRechazo] = useState<string>();

  function cambiarAbierto(abrir: boolean) {
    setAbierto(abrir);
    setActual(null);
    setRechazo(undefined);
    setCambiada(false);
  }

  return (
    <>
      <Button variant="outline" aria-expanded={abierto} onClick={() => cambiarAbierto(!abierto)}>
        <KeyRound /> Cambiar contraseña
      </Button>
      {cambiada && (
        <p
          role="status"
          className="flex min-h-8 items-center gap-2 text-sm text-emerald-800 dark:text-emerald-300"
        >
          <CheckCircle2 className="size-4" /> Tu contraseña quedó cambiada.
        </p>
      )}
      {abierto &&
        (actual === null ? (
          <PasoActual
            errorInicial={rechazo}
            onVerificada={setActual}
            onCancelar={() => cambiarAbierto(false)}
          />
        ) : (
          <PasoNueva
            actual={actual}
            onGuardada={() => {
              cambiarAbierto(false);
              setCambiada(true);
            }}
            onActualRechazada={(mensaje) => {
              setRechazo(mensaje);
              setActual(null);
            }}
            onCancelar={() => cambiarAbierto(false)}
          />
        ))}
    </>
  );
}
