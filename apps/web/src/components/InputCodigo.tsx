import { useRef, useState } from 'react';

import { cn } from '@/lib/utils';

// Campo del código de verificación (ADR 0015): una celda por dígito. Escribir pasa a la celda
// siguiente, borrar en una celda vacía vuelve a la anterior y las flechas se mueven entre celdas.
// Pegar el código entero (o el autocompletado del SMS, que llega a la primera celda) lo reparte
// desde la celda donde está el cursor. Al completar la última celda avisa con `onCompleto`.

const soloDigitos = (texto: string) => texto.replace(/\D/g, '');

export function InputCodigo({
  id,
  etiquetaId,
  valor,
  onChange,
  onCompleto,
  largo = 6,
  invalido = false,
  describedBy,
  deshabilitado = false,
}: {
  id: string;
  // id del <label> visible: nombra al grupo de celdas para el lector de pantalla.
  etiquetaId: string;
  valor: string;
  onChange: (valor: string) => void;
  onCompleto?: (valor: string) => void;
  largo?: number;
  invalido?: boolean;
  describedBy?: string;
  deshabilitado?: boolean;
}) {
  const [celdas, setCeldas] = useState<string[]>(() =>
    Array.from({ length: largo }, (_, i) => valor[i] ?? ''),
  );
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  // Cuando el formulario se vacía (por ejemplo, al pedir otro código), se vacían las celdas. Se
  // ajusta durante el render, comparando con el valor anterior, como recomienda React en lugar de
  // un efecto.
  const [valorAnterior, setValorAnterior] = useState(valor);
  if (valor !== valorAnterior) {
    setValorAnterior(valor);
    if (valor === '') setCeldas(Array.from({ length: largo }, () => ''));
  }

  const enfocar = (indice: number) => {
    const celda = refs.current[Math.max(0, Math.min(largo - 1, indice))];
    celda?.focus();
    celda?.select();
  };

  // Escribe `digitos` desde la celda `desde` en adelante y mueve el foco a la siguiente libre.
  function escribir(desde: number, digitos: string) {
    const nuevas = [...celdas];
    [...digitos].slice(0, largo - desde).forEach((digito, i) => {
      nuevas[desde + i] = digito;
    });
    setCeldas(nuevas);
    const codigo = nuevas.join('');
    onChange(codigo);
    enfocar(desde + digitos.length);
    if (nuevas.every((celda) => celda !== '')) onCompleto?.(codigo);
  }

  function borrar(indice: number) {
    const nuevas = [...celdas];
    nuevas[indice] = '';
    setCeldas(nuevas);
    onChange(nuevas.join(''));
  }

  function alCambiar(indice: number, texto: string) {
    const digitos = soloDigitos(texto);
    if (digitos === '') {
      borrar(indice);
      return;
    }
    // Una sola tecla reemplaza el dígito de la celda; más de uno es un pegado o el autocompletado.
    escribir(indice, digitos.length > 1 && celdas[indice] ? digitos.slice(-1) : digitos);
  }

  function alApretarTecla(indice: number, evento: React.KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'Backspace' && celdas[indice] === '' && indice > 0) {
      evento.preventDefault();
      borrar(indice - 1);
      enfocar(indice - 1);
    } else if (evento.key === 'ArrowLeft') {
      evento.preventDefault();
      enfocar(indice - 1);
    } else if (evento.key === 'ArrowRight') {
      evento.preventDefault();
      enfocar(indice + 1);
    }
  }

  function alPegar(indice: number, evento: React.ClipboardEvent<HTMLInputElement>) {
    const digitos = soloDigitos(evento.clipboardData.getData('text'));
    evento.preventDefault();
    if (digitos) escribir(indice, digitos);
  }

  return (
    <div
      role="group"
      aria-labelledby={etiquetaId}
      // Una columna igual por celda: entre todas ocupan el ancho del formulario, como el botón.
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${largo}, minmax(0, 1fr))` }}
    >
      {celdas.map((celda, i) => (
        <input
          key={i}
          ref={(elemento) => {
            refs.current[i] = elemento;
          }}
          // La primera celda lleva el id del label y el autocompletado del código que llega por SMS.
          id={i === 0 ? id : undefined}
          aria-label={`Dígito ${i + 1} de ${largo}`}
          aria-invalid={invalido || undefined}
          aria-describedby={describedBy}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          value={celda}
          disabled={deshabilitado}
          onChange={(evento) => alCambiar(i, evento.target.value)}
          onKeyDown={(evento) => alApretarTecla(i, evento)}
          onPaste={(evento) => alPegar(i, evento)}
          onFocus={(evento) => evento.target.select()}
          className={cn(
            'h-12 w-full min-w-0 rounded-lg border border-input bg-background text-center font-mono text-xl font-semibold text-foreground transition-colors outline-none',
            'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
            'disabled:cursor-not-allowed disabled:opacity-50',
            invalido && 'border-destructive ring-destructive/20',
            celda && !invalido && 'border-bordo/60',
          )}
        />
      ))}
    </div>
  );
}
