import type { CodigoPais } from '@confluens/shared';
import { ChevronDown } from 'lucide-react';
import { forwardRef } from 'react';

import { OPCIONES_PAIS } from '@/lib/paises';

// Selector del país del celular. Lo usan el registro y la pantalla para verificar el celular
// (ADR 0015), que también deja corregir el número. El número internacional lo arma
// telefonoInternacional() de lib/paises.ts.

// forwardRef: react-hook-form necesita el ref del <select> para fijar el país por defecto en el DOM
// (en React 18 el ref no llega como prop; mismo motivo que en components/ui/input.tsx).
export const SelectorPais = forwardRef<
  HTMLSelectElement,
  React.ComponentProps<'select'> & { valor: CodigoPais }
>(({ valor, ...props }, ref) => {
  const elegido = OPCIONES_PAIS.find((opcion) => opcion.pais === valor);
  // El <select> nativo queda invisible encima de la caja: se ve compacto (bandera y código) y
  // conserva el teclado, el lector de pantalla y el selector del celular.
  return (
    <div className="relative flex h-10 shrink-0 items-center gap-1 rounded-lg border border-input px-2.5 text-sm focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <span aria-hidden>{elegido?.bandera}</span>
      <span aria-hidden>+{elegido?.prefijo}</span>
      <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" />
      {/* AC5 de la auditoría de accesibilidad (WCAG 2.5.5): la caja visible mide 40 px de alto y
          el objetivo táctil tiene que llegar a 44. El select es invisible y está encima, así que
          se estira 4 px para arriba y 4 para abajo: el dedo tiene 46 px y nada se mueve de lugar
          (los campos del formulario están separados por 16 px). Los 4 px se cuentan desde el
          padding box, que mide 38 por los bordes de 1 px, no desde los 40 de la caja. */}
      <select
        ref={ref}
        aria-label="País del celular"
        className="absolute inset-x-0 -inset-y-1 cursor-pointer opacity-0"
        {...props}
      >
        {OPCIONES_PAIS.map((opcion) => (
          <option key={opcion.pais} value={opcion.pais}>
            {opcion.bandera} {opcion.nombre} (+{opcion.prefijo})
          </option>
        ))}
      </select>
    </div>
  );
});
SelectorPais.displayName = 'SelectorPais';
