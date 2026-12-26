import { esquemaCambiarMiContrasena } from '@confluens/shared';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { useState } from 'react';

import { InputContrasena } from '@/components/InputContrasena';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { VentanaFormulario } from '@/components/VentanaFormulario';
import { useCambiarMiContrasena, useVerificarMiContrasena } from '@/hooks/use-sesion';
import { ErrorApiCliente } from '@/lib/api';
import { ariaDeCampo, idDeError } from '@/lib/campo-accesible';

const esquemaActual = esquemaCambiarMiContrasena.pick({ actual: true });
const esquemaNueva = esquemaCambiarMiContrasena.pick({ nueva: true });

function mensajeDe(error: unknown, porDefecto: string) {
  return error instanceof ErrorApiCliente ? error.message : porDefecto;
}

function Campo({
  id,
  etiqueta,
  autoComplete,
  valor,
  error,
  enfocar,
  onCambiar,
}: {
  id: string;
  etiqueta: string;
  autoComplete: string;
  valor: string;
  error: string | undefined;
  enfocar?: boolean;
  onCambiar: (valor: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      <InputContrasena
        id={id}
        autoComplete={autoComplete}
        autoFocus={enfocar}
        value={valor}
        {...ariaDeCampo(id, error)}
        onChange={(e) => onCambiar(e.target.value)}
      />
      {error && (
        <p id={idDeError(id)} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// Paso 1: la contraseña actual. Recién cuando la API la da por buena se pasa a elegir la nueva.
function PasoActual({
  errorInicial,
  onVerificada,
}: {
  errorInicial: string | undefined;
  onVerificada: (actual: string) => void;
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
    <form onSubmit={manejarEnvio} className="space-y-4" noValidate>
      <Campo
        id="mi-contrasena-actual"
        etiqueta="Contraseña actual"
        autoComplete="current-password"
        valor={actual}
        error={error}
        enfocar
        onCambiar={setActual}
      />
      <Button type="submit" disabled={verificar.isPending}>
        {verificar.isPending ? 'Comprobando…' : 'Continuar'}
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
}: {
  actual: string;
  onGuardada: () => void;
  onActualRechazada: (mensaje: string) => void;
}) {
  const cambiar = useCambiarMiContrasena();
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [errores, setErrores] = useState<{ nueva?: string; repetida?: string }>({});

  function manejarEnvio(evento: React.FormEvent) {
    evento.preventDefault();
    cambiar.reset();
    const resultado = esquemaNueva.safeParse({ nueva });
    if (!resultado.success) {
      setErrores({ nueva: resultado.error.issues[0]!.message });
      return;
    }
    if (nueva !== repetida) {
      setErrores({ repetida: 'Las dos contraseñas nuevas no coinciden' });
      return;
    }
    setErrores({});
    cambiar.mutate(
      { actual, nueva },
      {
        onSuccess: onGuardada,
        // 422: la contraseña cambió desde otro lado entre los dos pasos. Se vuelve a pedir la actual.
        onError: (e) => {
          if (e instanceof ErrorApiCliente && e.code === 'BUSINESS_RULE_VIOLATION') {
            onActualRechazada(e.message);
          }
        },
      },
    );
  }

  return (
    <form onSubmit={manejarEnvio} className="space-y-4" noValidate>
      <Campo
        id="mi-contrasena-nueva"
        etiqueta="Contraseña nueva"
        autoComplete="new-password"
        valor={nueva}
        error={errores.nueva}
        enfocar
        onCambiar={setNueva}
      />
      <Campo
        id="mi-contrasena-repetida"
        etiqueta="Repetí la contraseña nueva"
        autoComplete="new-password"
        valor={repetida}
        error={errores.repetida}
        onCambiar={setRepetida}
      />
      {cambiar.isError && (
        <p role="alert" className="text-sm text-destructive">
          {mensajeDe(cambiar.error, 'No se pudo cambiar la contraseña.')}
        </p>
      )}
      <Button type="submit" disabled={cambiar.isPending}>
        {cambiar.isPending ? 'Guardando…' : 'Cambiar contraseña'}
      </Button>
    </form>
  );
}

// HU-30 del backlog: cada usuario cambia su contraseña desde Mi cuenta, con la actual (PO,
// 06/11/2026). Es opcional, así que queda como un botón chico que abre el formulario en una ventana
// (PO, 07/11/2026). Al cambiarla se cierran las demás sesiones abiertas; esta sigue.
export function BotonCambiarMiContrasena() {
  const [abierto, setAbierto] = useState(false);
  const [cambiada, setCambiada] = useState(false);
  // La actual ya comprobada, solo en memoria y mientras la ventana está abierta. null: paso 1.
  const [actual, setActual] = useState<string | null>(null);
  const [rechazo, setRechazo] = useState<string>();

  function cambiarAbierto(abrir: boolean) {
    setAbierto(abrir);
    setActual(null);
    setRechazo(undefined);
  }

  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setCambiada(false);
          cambiarAbierto(true);
        }}
      >
        <KeyRound /> Cambiar contraseña
      </Button>
      {cambiada && (
        <p className="flex items-center gap-2 text-sm text-emerald-800">
          <CheckCircle2 className="size-4" /> Tu contraseña quedó cambiada.
        </p>
      )}
      <VentanaFormulario
        abierto={abierto}
        onCambiarAbierto={cambiarAbierto}
        titulo="Cambiar contraseña"
        descripcion={
          actual === null
            ? 'Primero ingresá tu contraseña actual.'
            : 'Al menos 8 caracteres, y no una contraseña común. Se cierran tus sesiones abiertas en otros dispositivos.'
        }
      >
        {actual === null ? (
          <PasoActual errorInicial={rechazo} onVerificada={setActual} />
        ) : (
          <PasoNueva
            actual={actual}
            onGuardada={() => {
              setCambiada(true);
              cambiarAbierto(false);
            }}
            onActualRechazada={(mensaje) => {
              setRechazo(mensaje);
              setActual(null);
            }}
          />
        )}
      </VentanaFormulario>
    </>
  );
}
