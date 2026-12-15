import { LogOut } from 'lucide-react';
import { Dialog } from 'radix-ui';

import { Button } from '@/components/ui/button';

// Confirmación antes de cerrar la sesión (equipo, 13/12/2026): el botón «Salir» queda cerca de
// otros del encabezado y un clic de más sacaba al usuario del sistema. Mismo estilo que
// ConfirmarCancelacion, en lugar del confirm() del navegador.
export function ConfirmarSalida({
  abierto,
  onCambiarAbierto,
  aviso,
  saliendo = false,
  onConfirmar,
}: {
  abierto: boolean;
  onCambiarAbierto: (abierto: boolean) => void;
  // Algo que se pierde al salir (por ejemplo, la consulta a medio armar en el cotizador).
  aviso?: string | null;
  saliendo?: boolean;
  onConfirmar: () => void;
}) {
  return (
    <Dialog.Root open={abierto} onOpenChange={(abrir) => !saliendo && onCambiarAbierto(abrir)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card p-6 text-card-foreground shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <Dialog.Title className="flex items-center gap-2 text-lg font-semibold text-bordo">
            <LogOut className="size-5" /> ¿Cerrar sesión?
          </Dialog.Title>
          <Dialog.Description className="mt-3 text-sm text-muted-foreground">
            {aviso ? `${aviso} ` : ''}Para volver a entrar vas a tener que iniciar sesión de nuevo.
          </Dialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button type="button" variant="outline" disabled={saliendo}>
                Cancelar
              </Button>
            </Dialog.Close>
            <Button type="button" disabled={saliendo} onClick={onConfirmar}>
              <LogOut /> {saliendo ? 'Saliendo…' : 'Cerrar sesión'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
