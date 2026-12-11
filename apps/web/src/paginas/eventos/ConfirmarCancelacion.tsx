import { AlertTriangle, XCircle } from 'lucide-react';
import { Dialog } from 'radix-ui';

import { Button } from '@/components/ui/button';

// Confirmación de «Cancelar evento» / «Cancelar consulta» en una tarjeta del panel, en lugar del
// confirm() del navegador (equipo, 11/12/2026). Si el evento Reservado ya pasó el plazo de 48
// horas hábiles de RN-07, lo advierte arriba: no se bloquea, decide el responsable de eventos.
export function ConfirmarCancelacion({
  abierto,
  onCambiarAbierto,
  reservado,
  limiteVencido,
  cancelando,
  error,
  onConfirmar,
}: {
  abierto: boolean;
  onCambiarAbierto: (abierto: boolean) => void;
  // Evento confirmado (con seña) o consulta todavía sin seña.
  reservado: boolean;
  // «miércoles 09/12 a las 21:00» si ya venció el plazo del cliente; null si no.
  limiteVencido: string | null;
  cancelando: boolean;
  // El rechazo de la API (por ejemplo, si el evento ya se cobró).
  error: string | null;
  onConfirmar: () => void;
}) {
  const que = reservado ? 'evento' : 'consulta';
  return (
    <Dialog.Root open={abierto} onOpenChange={(abrir) => !cancelando && onCambiarAbierto(abrir)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-card p-6 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <Dialog.Title className="flex items-center gap-2 text-lg font-semibold text-bordo">
            <XCircle className="size-5 text-destructive" /> ¿Cancelar {reservado ? 'este' : 'esta'}{' '}
            {que}?
          </Dialog.Title>

          {limiteVencido && (
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                <strong>Fuera de plazo.</strong> Faltan menos de 48 horas hábiles para el evento.
                Según las condiciones de contratación, el cliente podía cancelar hasta el{' '}
                {limiteVencido}.
              </p>
            </div>
          )}

          <Dialog.Description className="mt-4 text-sm text-muted-foreground">
            {reservado ? 'El salón queda libre en ese horario y lo abonado no se reintegra. ' : ''}
            Esta acción no se puede deshacer.
          </Dialog.Description>

          {error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Dialog.Close asChild>
              <Button type="button" variant="outline" disabled={cancelando}>
                Volver
              </Button>
            </Dialog.Close>
            <Button
              type="button"
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={cancelando}
              onClick={onConfirmar}
            >
              {cancelando
                ? 'Cancelando…'
                : limiteVencido
                  ? `Cancelar ${que} igual`
                  : `Cancelar ${que}`}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
