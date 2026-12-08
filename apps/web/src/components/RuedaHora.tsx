import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

import { cn } from '@/lib/utils';

// La hora en 24 hs como las ruedas de la alarma del celular: una columna de horas (00 a 23) y otra
// de minutos que se deslizan, con la elegida en la franja del centro. Con los colores de Los Abuelos:
// fondo crema, franja bordó y filete dorado.
//
// Cada columna es un spinbutton (el patrón de ARIA para elegir un número de una serie): toma el
// foco con Tab, se mueve con las flechas, Re Pág / Av Pág, Inicio y Fin, y el lector de pantalla
// lee «Hora, 21 horas». Con el mouse se arrastra, se gira la rueda o se hace clic en un número; en
// el celular se desliza con el dedo (el scroll nativo, que frena en cada número).

const ALTO_OPCION = 40; // px: el h-10 de cada número.
const OPCIONES_VISIBLES = 5;
// Cuánto hay que arrastrar en el trackpad para pasar al número siguiente.
const UMBRAL_TRACKPAD = 24;
// Un movimiento de la rueda del mouse mayor que esto es un «clic» de la rueda: avanza un número
// (o varios, si el giro fue rápido).
const DELTA_DE_UN_CLIC = 50;
// Desde que el scroll se detiene hasta que se toma el número del centro como elegido.
const ESPERA_FIN_DE_SCROLL = 120;

const sinAnimaciones = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface ColumnaRuedaProps {
  etiqueta: string;
  opciones: number[];
  elegida: number;
  onElegir: (valor: number) => void;
  formato: (valor: number) => string;
  // Lo que lee el lector de pantalla: «21 horas», «30 minutos».
  textoParaLector: (valor: number) => string;
  // Cuántos números salta Re Pág / Av Pág.
  saltoDePagina: number;
  // Enter dentro de la rueda (por ejemplo, para aceptar el popover).
  onConfirmar?: () => void;
}

function ColumnaRueda({
  etiqueta,
  opciones,
  elegida,
  onElegir,
  formato,
  textoParaLector,
  saltoDePagina,
  onConfirmar,
}: ColumnaRuedaProps) {
  const refColumna = useRef<HTMLDivElement>(null);
  const refOpciones = useRef<(HTMLDivElement | null)[]>([]);
  const arrastre = useRef<{ y: number; top: number; movido: boolean } | null>(null);
  const temporizador = useRef<number | undefined>(undefined);
  const cuadro = useRef<number | undefined>(undefined);
  const acumuladoRueda = useRef(0);
  // El número hacia el que gira la columna con una animación (flechas, rueda del mouse, clic). Hasta
  // que llega, el scroll no cambia la elegida: si la animación tarda en arrancar, el fin de scroll
  // leería la posición vieja y la volvería atrás.
  const objetivo = useRef<number | null>(null);
  const indiceElegido = Math.max(0, opciones.indexOf(elegida));
  const ultimo = useRef({ opciones, onElegir, indiceElegido });
  useLayoutEffect(() => {
    ultimo.current = { opciones, onElegir, indiceElegido };
  });

  // El efecto de rueda: los números se apagan y se inclinan a medida que se alejan del centro, y el
  // del centro se pinta de bordó. Se toca el DOM directo para que acompañe el dedo sin re-renders.
  const pintar = useCallback(() => {
    const columna = refColumna.current;
    if (!columna) return;
    const centro = columna.scrollTop / ALTO_OPCION;
    refOpciones.current.forEach((opcion, i) => {
      if (!opcion) return;
      const distancia = Math.max(-2.5, Math.min(2.5, i - centro));
      const lejania = Math.abs(distancia);
      opcion.style.opacity = String(1 - lejania * 0.3);
      opcion.style.transform = `rotateX(${-distancia * 22}deg) scale(${1 - lejania * 0.07})`;
      opcion.dataset.centro = lejania < 0.5 ? 'si' : 'no';
    });
  }, []);

  const irA = useCallback(
    (indice: number, suave: boolean) => {
      const columna = refColumna.current;
      if (!columna) return;
      const top = indice * ALTO_OPCION;
      if (Math.abs(columna.scrollTop - top) < 1) {
        objetivo.current = null;
        return pintar();
      }
      const animado = suave && !sinAnimaciones();
      objetivo.current = animado ? indice : null;
      columna.scrollTo({ top, behavior: animado ? 'smooth' : 'auto' });
    },
    [pintar],
  );

  const elegirIndice = useCallback((indice: number) => {
    const { opciones, onElegir, indiceElegido } = ultimo.current;
    const acotado = Math.max(0, Math.min(opciones.length - 1, indice));
    if (acotado !== indiceElegido) onElegir(opciones[acotado]!);
    return acotado;
  }, []);

  // Al abrir, la elegida queda en el centro sin animación. Se mueve solo la columna:
  // scrollIntoView también correría la página entera detrás del popover.
  useLayoutEffect(() => {
    const columna = refColumna.current;
    if (!columna) return;
    columna.scrollTop = ultimo.current.indiceElegido * ALTO_OPCION;
    pintar();
  }, [pintar]);

  // Si cambian las opciones (se va un minuto suelto), los números se vuelven a pintar en su lugar.
  useLayoutEffect(() => {
    pintar();
  }, [opciones.length, pintar]);

  // Si la elegida cambia por las flechas, la rueda del mouse o un clic, la columna gira hasta ella
  // (también si estaba a mitad de otro giro). Mientras se arrastra, manda el mouse.
  useEffect(() => {
    if (!arrastre.current) irA(indiceElegido, true);
  }, [indiceElegido, irA]);

  // La rueda del mouse avanza de a un número por clic y el trackpad cada tanto recorrido. Se maneja a
  // mano (sin scroll nativo) para que un clic de la rueda no se saltee varios números. Necesita un
  // listener no pasivo para poder cancelar el scroll de la página.
  useEffect(() => {
    const columna = refColumna.current;
    if (!columna) return;
    function alGirar(evento: WheelEvent) {
      evento.preventDefault();
      const delta =
        evento.deltaMode === 1
          ? evento.deltaY * ALTO_OPCION
          : evento.deltaMode === 2
            ? evento.deltaY * ALTO_OPCION * OPCIONES_VISIBLES
            : evento.deltaY;
      let pasos = 0;
      if (Math.abs(delta) >= DELTA_DE_UN_CLIC) {
        // Un clic de la rueda mide ~100 px; un giro rápido junta varios en un solo evento.
        pasos = Math.sign(delta) * Math.max(1, Math.round(Math.abs(delta) / 100));
        acumuladoRueda.current = 0;
      } else {
        acumuladoRueda.current += delta;
        pasos = Math.trunc(acumuladoRueda.current / UMBRAL_TRACKPAD);
        acumuladoRueda.current -= pasos * UMBRAL_TRACKPAD;
      }
      if (pasos !== 0) elegirIndice(ultimo.current.indiceElegido + pasos);
    }
    columna.addEventListener('wheel', alGirar, { passive: false });
    return () => columna.removeEventListener('wheel', alGirar);
  }, [elegirIndice]);

  useEffect(
    () => () => {
      window.clearTimeout(temporizador.current);
      if (cuadro.current !== undefined) window.cancelAnimationFrame(cuadro.current);
    },
    [],
  );

  function alDesplazar() {
    if (cuadro.current === undefined) {
      cuadro.current = window.requestAnimationFrame(() => {
        cuadro.current = undefined;
        pintar();
      });
    }
    // Con el dedo (o el scroll del lector de pantalla), el número que quedó en el centro al frenar
    // es el elegido. Durante un giro animado no cambia nada: termina justo en la elegida.
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => {
      const columna = refColumna.current;
      if (!columna || arrastre.current) return;
      if (objetivo.current !== null) {
        if (Math.abs(columna.scrollTop - objetivo.current * ALTO_OPCION) < 1)
          objetivo.current = null;
        return;
      }
      elegirIndice(Math.round(columna.scrollTop / ALTO_OPCION));
    }, ESPERA_FIN_DE_SCROLL);
  }

  function alPresionarTecla(evento: React.KeyboardEvent<HTMLDivElement>) {
    const { indiceElegido, opciones } = ultimo.current;
    const destino: Record<string, number> = {
      ArrowUp: indiceElegido + 1,
      ArrowDown: indiceElegido - 1,
      PageUp: indiceElegido + saltoDePagina,
      PageDown: indiceElegido - saltoDePagina,
      Home: 0,
      End: opciones.length - 1,
    };
    if (evento.key === 'Enter' && onConfirmar) {
      evento.preventDefault();
      onConfirmar();
      return;
    }
    const indice = destino[evento.key];
    if (indice === undefined) return;
    evento.preventDefault();
    elegirIndice(indice);
  }

  // Arrastrar con el mouse (el dedo ya lo resuelve el scroll nativo). La captura del puntero se toma
  // recién cuando se movió: así un clic simple sigue llegando al número.
  function alBajarPuntero(evento: React.PointerEvent<HTMLDivElement>) {
    if (evento.pointerType !== 'mouse' || evento.button !== 0 || !refColumna.current) return;
    objetivo.current = null;
    arrastre.current = { y: evento.clientY, top: refColumna.current.scrollTop, movido: false };
  }

  function alMoverPuntero(evento: React.PointerEvent<HTMLDivElement>) {
    const columna = refColumna.current;
    const estado = arrastre.current;
    if (!columna || !estado) return;
    const dy = evento.clientY - estado.y;
    if (!estado.movido && Math.abs(dy) > 3) {
      estado.movido = true;
      columna.setPointerCapture(evento.pointerId);
      // Sin el imán del scroll mientras se arrastra: si no, la columna salta de número en número.
      columna.style.scrollSnapType = 'none';
    }
    if (estado.movido) columna.scrollTop = estado.top - dy;
  }

  function alSoltarPuntero() {
    const columna = refColumna.current;
    const estado = arrastre.current;
    arrastre.current = null;
    if (!columna || !estado?.movido) return;
    columna.style.scrollSnapType = '';
    irA(elegirIndice(Math.round(columna.scrollTop / ALTO_OPCION)), true);
  }

  return (
    <div className="relative rounded-lg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-bordo/40">
      <div
        ref={refColumna}
        role="spinbutton"
        tabIndex={0}
        aria-label={etiqueta}
        aria-valuenow={elegida}
        aria-valuemin={opciones[0]}
        aria-valuemax={opciones[opciones.length - 1]}
        aria-valuetext={textoParaLector(elegida)}
        onKeyDown={alPresionarTecla}
        onScroll={alDesplazar}
        onPointerDown={alBajarPuntero}
        onPointerMove={alMoverPuntero}
        onPointerUp={alSoltarPuntero}
        onPointerCancel={alSoltarPuntero}
        // Si el dedo agarra la columna a mitad de un giro, manda el dedo.
        onTouchStart={() => {
          objetivo.current = null;
        }}
        className="h-[200px] w-16 cursor-grab snap-y snap-mandatory overflow-y-auto overscroll-contain py-[80px] outline-none select-none [perspective:480px] [scrollbar-width:none] [touch-action:pan-y] active:cursor-grabbing [&::-webkit-scrollbar]:hidden"
        style={{
          maskImage: 'linear-gradient(to bottom, transparent, #000 30%, #000 70%, transparent)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent, #000 30%, #000 70%, transparent)',
        }}
      >
        {opciones.map((opcion, i) => (
          <div
            key={opcion}
            ref={(nodo) => {
              refOpciones.current[i] = nodo;
            }}
            aria-hidden="true"
            onClick={() => irA(elegirIndice(i), true)}
            className="flex h-10 snap-center items-center justify-center text-xl text-muted-foreground tabular-nums [backface-visibility:hidden] data-[centro=si]:font-semibold data-[centro=si]:text-bordo dark:data-[centro=si]:text-dorado-claro"
          >
            {formato(opcion)}
          </div>
        ))}
      </div>
    </div>
  );
}

const HORAS = Array.from({ length: 24 }, (_, i) => i);

const dosDigitos = (n: number) => n.toString().padStart(2, '0');

interface RuedaHoraProps {
  hora: number; // 0..23
  minuto: number;
  onCambiar: (cambio: { hora?: number; minuto?: number }) => void;
  // Los minutos que se ofrecen (por ejemplo, de a 5). Un minuto suelto que ya traiga el valor se suma
  // a la columna para que abrir y aceptar no lo cambie.
  minutos: number[];
  onConfirmar?: () => void;
  className?: string;
}

export function RuedaHora({
  hora,
  minuto,
  onCambiar,
  minutos,
  onConfirmar,
  className,
}: RuedaHoraProps) {
  const opcionesMinutos = minutos.includes(minuto)
    ? minutos
    : [...minutos, minuto].sort((a, b) => a - b);
  return (
    <div
      className={cn(
        'relative flex items-center justify-center gap-1 rounded-xl bg-crema px-4 ring-1 ring-dorado/40 dark:bg-muted',
        className,
      )}
    >
      {/* La franja del centro, detrás de las dos columnas: marca la hora elegida. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2 top-1/2 h-10 -translate-y-1/2 rounded-lg bg-bordo/10 ring-1 ring-dorado/60 ring-inset"
      />
      <ColumnaRueda
        etiqueta="Hora"
        opciones={HORAS}
        elegida={hora}
        onElegir={(valor) => onCambiar({ hora: valor })}
        formato={dosDigitos}
        textoParaLector={(valor) => `${valor} ${valor === 1 ? 'hora' : 'horas'}`}
        saltoDePagina={3}
        onConfirmar={onConfirmar}
      />
      <span
        aria-hidden="true"
        className="relative pb-0.5 text-xl font-semibold text-bordo dark:text-dorado-claro"
      >
        :
      </span>
      <ColumnaRueda
        etiqueta="Minutos"
        opciones={opcionesMinutos}
        elegida={minuto}
        onElegir={(valor) => onCambiar({ minuto: valor })}
        formato={dosDigitos}
        textoParaLector={(valor) => `${valor} ${valor === 1 ? 'minuto' : 'minutos'}`}
        saltoDePagina={3}
        onConfirmar={onConfirmar}
      />
    </div>
  );
}
