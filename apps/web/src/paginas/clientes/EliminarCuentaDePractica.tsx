import { Trash2 } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { useEliminarCuentaDePractica } from '@/hooks/use-clientes';
import { ErrorApiCliente } from '@/lib/api';

// TEMPORAL, para practicar la presentación de la tesis (Franco, 14/12/2026): se quita después,
// junto con la ruta DELETE /clientes/:id/cuenta-practica. Franco se registra como cliente, muestra
// el sistema y borra la cuenta desde acá para repetir. Con cualquier otro cliente no se muestra, y
// la API controla el mismo correo.
const CORREO_CUENTA_DE_PRACTICA = 'francorossi0811@gmail.com';

export function EliminarCuentaDePractica({
  clienteId,
  correo,
  onEliminada,
}: {
  clienteId: number;
  correo: string;
  onEliminada: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const eliminar = useEliminarCuentaDePractica();
  const eliminando = eliminar.isPending;

  if (correo.trim().toLowerCase() !== CORREO_CUENTA_DE_PRACTICA) return null;

  return (
    <div className="flex justify-end border-t pt-4">
      <Dialog.Root open={abierto} onOpenChange={(abrir) => !eliminando && setAbierto(abrir)}>
        <Dialog.Trigger asChild>
          <Button type="button" variant="outline" size="sm" className="text-destructive">
            <Trash2 /> Eliminar cuenta de práctica
          </Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card p-6 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
            <Dialog.Title className="flex items-center gap-2 text-lg font-semibold text-bordo">
              <Trash2 className="size-5 text-destructive" /> ¿Eliminar la cuenta de práctica?
            </Dialog.Title>
            <Dialog.Description className="mt-4 text-sm text-muted-foreground">
              Se borran el cliente, su usuario de la web y todas sus consultas, eventos,
              presupuestos y pagos. Después se puede volver a registrar con el mismo correo. Esta
              acción no se puede deshacer.
            </Dialog.Description>

            {eliminar.error && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {eliminar.error instanceof ErrorApiCliente
                  ? eliminar.error.message
                  : 'No se pudo eliminar la cuenta.'}
              </p>
            )}

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild>
                <Button type="button" variant="outline" disabled={eliminando}>
                  Volver
                </Button>
              </Dialog.Close>
              <Button
                type="button"
                className="bg-destructive text-white hover:bg-destructive/90"
                disabled={eliminando}
                onClick={() =>
                  eliminar.mutate(clienteId, {
                    onSuccess: () => {
                      setAbierto(false);
                      onEliminada();
                    },
                  })
                }
              >
                {eliminando ? 'Eliminando…' : 'Eliminar cuenta'}
              </Button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
