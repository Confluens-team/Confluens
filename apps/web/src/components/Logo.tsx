import { cn } from '@/lib/utils';

// Logo de Los Abuelos para todo lo que ve el cliente (13/12/2026: el logo oficial "LA" que pasó el
// cliente, en public/los-abuelos-logo.png, en lugar del círculo con las iniciales).
export function Logo({
  className,
  claro = false,
  compacto = false,
}: {
  className?: string;
  claro?: boolean;
  // En pantallas chicas deja solo el isotipo (lo usa el encabezado).
  compacto?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <img
        src="/los-abuelos-logo.png"
        alt=""
        width={44}
        height={44}
        className={cn(
          'size-11 shrink-0 rounded-md object-cover shadow-sm ring-1',
          claro ? 'ring-dorado/60' : 'ring-dorado/40',
        )}
        aria-hidden
      />
      <span className={cn('flex-col leading-none', compacto ? 'hidden sm:flex' : 'flex')}>
        <span
          className={cn(
            'font-serif text-lg font-semibold tracking-[0.12em] whitespace-nowrap',
            claro ? 'text-crema' : 'text-bordo',
          )}
        >
          LOS ABUELOS
        </span>
        <span
          className={cn(
            'mt-1 text-[0.6rem] font-medium tracking-[0.22em] whitespace-nowrap uppercase',
            claro ? 'text-crema/70' : 'text-muted-foreground',
          )}
        >
          Servicios gastronómicos
        </span>
      </span>
    </span>
  );
}
