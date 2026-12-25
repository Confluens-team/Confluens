import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';

import { PoliticaPrivacidad } from './PoliticaPrivacidad';
import { TerminosCondiciones } from './TerminosCondiciones';

export type DocumentoLegal = 'terminos' | 'privacidad';

// Si cambia algo de fondo en alguno de los dos textos, actualizar la fecha.
const ULTIMA_ACTUALIZACION = '25 de diciembre de 2026';

const TITULOS: Record<DocumentoLegal, string> = {
  terminos: 'Términos y condiciones',
  privacidad: 'Política de privacidad',
};

// Los textos legales se leen en una ventana sobre la pantalla en la que está el cliente, sin salir
// de ella (equipo, 09/12/2026: no son páginas aparte). Se abren desde el pie de la landing y desde
// la casilla de aceptación del registro; adentro de los términos hay un acceso a la política.
export function VentanaLegal({
  documento,
  onCambiarDocumento,
}: {
  documento: DocumentoLegal | null;
  // null la cierra.
  onCambiarDocumento: (documento: DocumentoLegal | null) => void;
}) {
  return (
    <Dialog.Root
      open={documento !== null}
      onOpenChange={(abrir) => !abrir && onCambiarDocumento(null)}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-bordo-oscuro/60 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl bg-papel shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="flex items-start justify-between gap-4 border-b border-bordo/10 px-6 pt-6 pb-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-dorado uppercase">
                Legales
              </p>
              <Dialog.Title className="mt-1 font-serif text-2xl font-semibold text-bordo">
                {documento ? TITULOS[documento] : ''}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-xs text-muted-foreground">
                Última actualización: {ULTIMA_ACTUALIZACION}
              </Dialog.Description>
            </div>
            <Dialog.Close
              className="rounded-md p-1 text-muted-foreground hover:bg-muted"
              aria-label="Cerrar"
            >
              <X className="size-5" />
            </Dialog.Close>
          </div>
          {/* key: al pasar de un texto al otro, el scroll vuelve arriba. */}
          <div
            key={documento ?? 'cerrada'}
            className="space-y-6 overflow-y-auto px-6 py-5 text-sm leading-relaxed text-foreground/90"
          >
            {documento === 'terminos' && (
              <TerminosCondiciones onVerPrivacidad={() => onCambiarDocumento('privacidad')} />
            )}
            {documento === 'privacidad' && <PoliticaPrivacidad />}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
