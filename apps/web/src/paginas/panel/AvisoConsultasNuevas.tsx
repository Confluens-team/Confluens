import { Bell, BellOff, BellRing } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { notificar, soportaAvisos } from '@/paginas/panel/avisos-de-consultas';

// La campana del encabezado: activa los avisos (el navegador solo deja pedir permiso con un clic) y
// dice en qué estado están.
export function BotonAvisos({
  nuevas,
  onVerConsultas,
}: {
  nuevas: number;
  onVerConsultas: () => void;
}) {
  const [permiso, setPermiso] = useState<NotificationPermission | null>(() =>
    soportaAvisos() ? Notification.permission : null,
  );
  if (permiso === null) return null;

  async function activar() {
    const respuesta = await Notification.requestPermission();
    setPermiso(respuesta);
    if (respuesta === 'granted') {
      await notificar(
        'Avisos activados',
        'Te vamos a avisar cuando llegue una consulta nueva mientras el panel esté abierto.',
        'avisos-activados',
      ).catch(() => undefined);
    }
  }

  const titulo =
    permiso === 'granted'
      ? nuevas > 0
        ? `${nuevas === 1 ? 'Hay 1 consulta nueva' : `Hay ${nuevas} consultas nuevas`}. Los avisos están activados.`
        : 'Los avisos de consultas nuevas están activados'
      : permiso === 'denied'
        ? 'El navegador bloqueó los avisos. Habilitalos desde la configuración del sitio.'
        : 'Activar avisos de consultas nuevas';
  const Icono = permiso === 'granted' ? BellRing : permiso === 'denied' ? BellOff : Bell;

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={permiso === 'default' ? () => void activar() : onVerConsultas}
      aria-label={titulo}
      title={titulo}
      className="relative"
    >
      <Icono />
      {nuevas > 0 && (
        <span className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[0.6rem] leading-4 font-bold text-white">
          {nuevas > 99 ? '99+' : nuevas}
        </span>
      )}
    </Button>
  );
}
