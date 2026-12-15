import {
  ArrowRight,
  Ban,
  CalendarClock,
  CalendarX,
  Car,
  Check,
  ChefHat,
  CreditCard,
  Hammer,
  HandCoins,
  Maximize2,
  MapPin,
  PencilLine,
  Receipt,
  RefreshCw,
  Share2,
  UserX,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState } from 'react';

import { ConfluensMarca } from '@/components/ConfluensMarca';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { useFormatosArmado } from '@/hooks/use-formatos-armado';
import { FOTOS, fotoOptimizada } from '@/lib/fotos';
import { cn } from '@/lib/utils';
import { SalonesPublicos } from '@/paginas/salones/SalonesPublicos';
import { type DocumentoLegal, VentanaLegal } from '@/paginas/legales/VentanaLegal';
import { ServiciosPublicos } from '@/paginas/servicios/ServiciosPublicos';
import {
  CONDICIONES_DE_CONTRATACION,
  CONTACTO,
  EMPRESA,
  FORMATOS_DE_ARMADO,
  INCLUIDO_SIN_CARGO,
  INSTAGRAM,
  UBICACION,
} from './datos-institucionales';

const NUMERALES = ['I', 'II', 'III', 'IV', 'V'];

// Un ícono por condición. Tipado por el nombre: si se agrega una condición en
// datos-institucionales.ts, el compilador pide su ícono acá.
const ICONO_POR_CONDICION: Record<
  (typeof CONDICIONES_DE_CONTRATACION)[number]['condicion'],
  LucideIcon
> = {
  Precios: Receipt,
  Seña: HandCoins,
  'Validez del presupuesto': CalendarClock,
  'Falta de anticipo': RefreshCw,
  Cancelación: CalendarX,
  Reintegro: Ban,
  Modificaciones: PencilLine,
  Ausencias: UserX,
  'Gastos extra': Wallet,
  'Medios de pago': CreditCard,
  'Armado y montaje': Hammer,
  'Ingreso de alimentos': UtensilsCrossed,
};

// AC3 de la auditoría de accesibilidad: los llamados a la acción de la landing (consultar, cotizar
// e iniciar sesión) son la puerta de entrada del cliente, así que se agrandan para que se vean de
// lejos y con visión reducida: 56 px de alto —WCAG 2.5.5 pide 44—, texto de 18 px (el umbral de
// "texto grande" de WCAG 1.4.3) y relleno amplio. `whitespace-normal` saca el `whitespace-nowrap`
// del botón base: con la tipografía del navegador agrandada el texto pasa a dos renglones en vez
// de desbordar (WCAG 1.4.4). El botón de la barra superior no entra acá: ahí el alto es fijo.
const CTA_BASE =
  'h-auto min-h-14 gap-2.5 px-6 py-3 text-base font-semibold tracking-wide whitespace-normal shadow-md sm:px-8 sm:text-lg';

// Sobre las secciones oscuras (portada y cierre): dorado macizo con texto bordó, 5.7:1. Si algún
// día vuelve un CTA sobre el papel crema, el dorado no sirve de fondo ahí: da 2.8:1 y no llega al
// 3:1 que WCAG 1.4.11 pide para el contorno de un control. Sobre crema va bordó macizo (11:1).
const CTA_DORADO = `${CTA_BASE} bg-dorado text-bordo-oscuro hover:bg-dorado/90`;

// Secundario de la portada, apoyado sobre la foto: el contorno pasa de 1 px al 40 % (3.4:1) a
// 2 px al 70 % y suma un velo bordó, para que se lea como botón y no como texto suelto.
const CTA_CLARO = `${CTA_BASE} border-2 border-crema/70 bg-bordo-oscuro/30 text-crema backdrop-blur-sm hover:bg-crema/15 hover:text-crema`;

// Filete dorado de un pixel entre una sección y la siguiente, en el corte de color o de fondo
// (equipo, 13/12/2026). Ocupa todo el ancho: las secciones angostas no pueden llevarlo como borde.
function FiloDorado() {
  return <div aria-hidden className="h-px w-full bg-dorado/70" />;
}

// Encabezado de sección con el filete dorado del tarifario.
function TituloSeccion({
  antetitulo,
  titulo,
  bajada,
  claro = false,
}: {
  antetitulo: string;
  titulo: string;
  bajada?: string;
  claro?: boolean;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      {/* AC1: el mismo rótulo se usa sobre crema y sobre bordó; el tono del dorado acompaña. */}
      <p
        className={`text-sm font-semibold tracking-[0.2em] uppercase ${
          claro ? 'text-dorado-claro' : 'text-dorado-texto'
        }`}
      >
        {antetitulo}
      </p>
      <h2
        className={`mt-3 text-3xl font-semibold sm:text-4xl ${claro ? 'text-crema' : 'text-bordo'}`}
      >
        {titulo}
      </h2>
      <div className="mx-auto mt-5 flex items-center justify-center gap-3" aria-hidden>
        <span className="h-px w-12 bg-dorado/60" />
        <span className="size-1.5 rotate-45 bg-dorado" />
        <span className="h-px w-12 bg-dorado/60" />
      </div>
      {bajada && (
        <p
          className={`mt-5 font-display text-2xl italic ${claro ? 'text-crema/90' : 'text-foreground'}`}
        >
          {bajada}
        </p>
      )}
    </div>
  );
}

// Landing pública (HU-07, sobre la carta de presentación de HU-14): presenta salones, oferta
// gastronómica, ubicación, redes, formatos de armado y condiciones de contratación. No requiere
// autenticación (criterio 1 de HU-07 y criterio 2 de HU-14).
//
// Salones y servicios se leen de la API (criterio 4: los cambios se reflejan sin publicación
// manual). Lo institucional es estático, en datos-institucionales.ts.
//
// Sin precios en toda la pantalla: los ve el cliente registrado en el cotizador. Los tres CTA que
// abren el cotizador ("Consultá para hacer tu evento" en el hero, "Cotizá tu evento" en el
// encabezado fijo y el del cierre) piden iniciar sesión o crear la cuenta. Desde la entrevista del
// 24/09/2026 no hay consulta sin cuenta: toda consulta del canal público pasa por el registro
// (dominio.md, "Canal público").
//
// Tres y no cinco: antes cada sección tenía el suyo y la página se leía como cinco caminos
// distintos en lugar de una acción repetida. Se quitaron el de esta sección y el de cada ficha de
// salón (ver SalonesPublicos, que documenta el criterio de HU-07 que eso deja sin cumplir).
export function Landing({ onCotizar }: { onCotizar: (salonId?: number) => void }) {
  // Los formatos con su foto salen de la API; si no responde, los del tarifario sin foto, para que
  // la sección no quede vacía.
  const { data: formatosDeLaApi } = useFormatosArmado();
  const [documentoLegal, setDocumentoLegal] = useState<DocumentoLegal | null>(null);
  // El formato de armado cuya foto está abierta en grande (equipo, 13/12/2026).
  const [formatoAmpliado, setFormatoAmpliado] = useState<{
    nombre: string;
    fotoUrl: string;
  } | null>(null);
  // Abierta y cerrada van aparte del formato: al cerrar, la foto se queda hasta que termina la
  // animación de salida, y no desaparece de golpe.
  const [ampliadoAbierto, setAmpliadoAbierto] = useState(false);
  const [fotoAmpliadaLista, setFotoAmpliadaLista] = useState(false);
  const formatosDeArmado =
    formatosDeLaApi ?? FORMATOS_DE_ARMADO.map((nombre) => ({ nombre, fotoUrl: null }));

  return (
    <main className="fondo-papel text-foreground">
      {/* Portada */}
      <section className="relative isolate flex min-h-[88vh] items-end overflow-hidden">
        <img
          src={FOTOS.auditorio}
          alt="Auditorio del Hotel Dr. César Carman armado en formato conferencia"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-bordo-oscuro/95 via-bordo-oscuro/75 to-bordo-oscuro/55" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

        <div className="mx-auto w-full max-w-6xl px-4 pt-28 pb-10 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold tracking-[0.2em] text-dorado-claro uppercase">
              Hotel Dr. César Carman · Córdoba
            </p>
            <h1 className="mt-5 text-4xl leading-[1.1] font-semibold text-crema sm:text-6xl">
              Tu evento, en el salón que se ajusta a vos
            </h1>
            <p className="mt-6 font-display text-2xl text-crema/95 italic">
              Cinco salones, gastronomía propia y un equipo que se ocupa de cada detalle.
            </p>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <Button size="lg" className={CTA_DORADO} onClick={() => onCotizar()}>
                Consultá para hacer tu evento <ArrowRight className="size-5" />
              </Button>
              <Button size="lg" variant="outline" className={CTA_CLARO} asChild>
                <a href="#salones">Conocé los salones</a>
              </Button>
            </div>
          </div>

          <dl className="mt-16 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-crema/15 ring-1 ring-crema/15 backdrop-blur-md md:grid-cols-4">
            {[
              { icono: Users, valor: 'Hasta 280', detalle: 'personas en el Auditorio' },
              { icono: Receipt, valor: '5 salones', detalle: 'de 24 a 289 m²' },
              { icono: ChefHat, valor: 'Gastronomía', detalle: 'propia, del coffee a la cena' },
              { icono: Car, valor: '100 autos', detalle: 'estacionamiento sin cargo' },
            ].map(({ icono: Icono, valor, detalle }) => (
              // AC2 de la auditoría de accesibilidad (WCAG 1.4.3): estas celdas se apoyan sobre
              // la foto del hero, en la mitad donde el degradado ya casi no cubre, así que el
              // contraste dependía de qué tan clara fuera la imagen. Con el velo al 80 % el peor
              // caso posible (una zona blanca de la foto) da 7.8:1 para el dato y 6.2:1 para el
              // detalle, que antes quedaba en 2.8:1.
              <div key={valor} className="bg-bordo-oscuro/80 px-5 py-4 text-crema">
                <Icono className="size-4 text-dorado" />
                <dt className="mt-2 font-serif text-lg font-semibold">{valor}</dt>
                <dd className="text-xs text-crema/85">{detalle}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
      <FiloDorado />

      {/* Presentación */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2">
        <div>
          <p className="text-sm font-semibold tracking-[0.2em] text-dorado-texto uppercase">
            Los Abuelos Servicios Gastronómicos SRL
          </p>
          <h2 className="mt-3 text-3xl font-semibold text-bordo sm:text-4xl">
            Eventos sociales y empresariales con sello propio
          </h2>
          <p className="mt-6 leading-relaxed text-muted-foreground">
            Congresos, capacitaciones, lanzamientos, almuerzos de trabajo y celebraciones. Te
            acompañamos desde la primera consulta hasta el último café: elegís el salón, el armado y
            la propuesta gastronómica, y nosotros nos ocupamos del resto.
          </p>
          <p className="mt-6 font-display text-2xl text-bordo italic">
            “Le agradecemos que se haya contactado con nosotros.”
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <img
            src={FOTOS.mozo}
            alt="Mozo sirviendo empanadas"
            className="h-80 w-full rounded-2xl object-cover shadow-lg"
          />
          <div className="flex flex-col gap-4 pt-10">
            <img
              src={FOTOS.emplatado}
              alt="Emplatado de un almuerzo"
              className="h-56 w-full rounded-2xl object-cover shadow-lg"
            />
            <img
              src={FOTOS.evento}
              alt="Salón armado en formato banquete durante un evento"
              className="h-40 w-full rounded-2xl object-cover shadow-lg"
            />
          </div>
        </div>
      </section>
      <FiloDorado />

      {/* Salones (HU-07) */}
      <section id="salones" className="scroll-mt-20 py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <TituloSeccion
            antetitulo="Nuestros salones"
            titulo="Un espacio para cada evento"
            bajada="Mirá la capacidad y las distribuciones de cada salón."
          />
          <SalonesPublicos />
        </div>
      </section>
      <FiloDorado />

      {/* Gastronomía */}
      <section id="gastronomia" className="scroll-mt-20 bg-bordo-oscuro py-24 text-crema">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <TituloSeccion
            antetitulo="Servicios gastronómicos"
            titulo="Nuestra carta para eventos"
            bajada="Se suman al evento según la cantidad de personas que definas."
            claro
          />
          <div className="mt-12 grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { src: FOTOS.desayuno, alt: 'Mesa de desayuno con medialunas y frutas' },
              { src: FOTOS.almuerzo, alt: 'Cazuelas y copas en una mesa de almuerzo' },
              { src: FOTOS.emplatado, alt: 'Platos de almuerzo emplatados' },
              { src: FOTOS.mesaVinos, alt: 'Mesa de cena con vinos' },
            ].map((foto) => (
              <img
                key={foto.src}
                src={foto.src}
                alt={foto.alt}
                className="h-44 w-full rounded-xl object-cover opacity-90 ring-1 ring-crema/10 md:h-56"
              />
            ))}
          </div>
          <ServiciosPublicos />
        </div>
      </section>
      <FiloDorado />

      {/* Formatos de armado e incluido sin cargo */}
      <section id="armado" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-24 pb-16 sm:px-6">
        <TituloSeccion
          antetitulo="Armado y servicios"
          titulo="Cada salón, a la medida de tu evento"
          bajada="Elegí el formato de armado; lo que ves abajo viene incluido con el salón."
        />
        {/* Tres por fila en pantallas grandes y dos en las medianas; la última fila queda centrada.
            Con foto, la tarjeta es un botón: al hacer click la foto se abre en grande. */}
        <ol className="mt-12 flex flex-wrap justify-center gap-5">
          {formatosDeArmado.map((formato, indice) => (
            <li
              key={formato.nombre}
              className="w-full overflow-hidden rounded-xl bg-card text-center shadow-sm ring-1 ring-border sm:w-[calc(50%-0.625rem)] lg:w-[calc(33.333%-0.85rem)]"
            >
              {formato.fotoUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormatoAmpliado({ nombre: formato.nombre, fotoUrl: formato.fotoUrl! });
                    setFotoAmpliadaLista(false);
                    setAmpliadoAbierto(true);
                  }}
                  className="group relative block w-full cursor-zoom-in overflow-hidden focus-visible:ring-2 focus-visible:ring-dorado focus-visible:outline-none"
                  aria-label={`Ver en grande el formato ${formato.nombre}`}
                >
                  <img
                    src={fotoOptimizada(formato.fotoUrl, 900)}
                    alt={`Salón armado en formato ${formato.nombre}`}
                    className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                  <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-bordo-oscuro/70 text-crema opacity-90 transition-opacity group-hover:opacity-100">
                    <Maximize2 className="size-4" aria-hidden />
                  </span>
                </button>
              ) : (
                // Mientras no se suba la foto desde Landing y fotos, el número del formato, del
                // mismo tamaño que la foto para que las tarjetas no queden desparejas.
                <span className="flex aspect-[4/3] items-center justify-center bg-muted/40 font-serif text-5xl text-dorado-texto">
                  {NUMERALES[indice]}
                </span>
              )}
              <p className="p-4 text-lg font-medium text-bordo">{formato.nombre}</p>
            </li>
          ))}
        </ol>

        <div className="mt-10 rounded-2xl bg-card p-8 shadow-sm ring-1 ring-border">
          <h3 className="text-xl font-semibold text-bordo">Incluido sin cargo</h3>
          <ul className="mt-6 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {INCLUIDO_SIN_CARGO.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-dorado" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <FiloDorado />

      {/* Condiciones de contratación */}
      <section id="condiciones" className="scroll-mt-20 pt-16 pb-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <TituloSeccion
            antetitulo="Condiciones de contratación"
            titulo="Todo claro desde el principio"
            bajada="Las mismas que figuran en el presupuesto que te enviamos."
          />
          <dl className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {CONDICIONES_DE_CONTRATACION.map(({ condicion, detalle }) => {
              const Icono = ICONO_POR_CONDICION[condicion];
              return (
                <div
                  key={condicion}
                  className="flex gap-4 rounded-2xl bg-card p-5 shadow-sm ring-1 ring-border transition-shadow hover:shadow-md hover:ring-dorado/60"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-bordo text-dorado-claro">
                    <Icono className="size-5" aria-hidden />
                  </span>
                  <div>
                    <dt className="font-semibold text-bordo">{condicion}</dt>
                    <dd className="mt-1 text-foreground/80">{detalle}</dd>
                  </div>
                </div>
              );
            })}
          </dl>
        </div>
      </section>
      <FiloDorado />

      {/* Llamado final y ubicación, en dos columnas: la consulta siempre pasa por la cuenta del
          cliente; el mapa es solo vista y el click lo cubre el link, que abre Google Maps. */}
      <section id="contacto" className="relative isolate scroll-mt-20 overflow-hidden py-24">
        <img
          src={FOTOS.mesaVinos}
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover"
        />
        {/* AC2: el rótulo en versalitas necesita 4.5:1 contra la zona más clara de la foto;
            con el velo al 85 % quedaba en 4.25:1 y con el 92 % llega a 5.3:1. */}
        <div className="absolute inset-0 -z-10 bg-bordo-oscuro/92" />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 text-crema sm:px-6 lg:grid-cols-2">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <p className="text-sm font-semibold tracking-[0.2em] text-dorado-claro uppercase">
              Hagamos tu evento
            </p>
            <h2 className="mt-3 text-3xl font-semibold sm:text-5xl">Tu presupuesto, en minutos</h2>
            <p className="mt-6 font-display text-2xl text-crema/90 italic">
              Iniciá sesión o creá tu cuenta con tu nombre, email, teléfono y una contraseña, y armá
              tu presupuesto estimado con los precios vigentes.
            </p>
            <ul className="mt-8 grid gap-3 text-left text-sm text-crema/85">
              {[
                'Elegís fecha, cantidad de personas y salón',
                'Sumás la gastronomía que quieras',
                'Ves al instante el subtotal, el IVA y el total',
                'Tu presupuesto tiene una validez de 10 días',
              ].map((paso) => (
                <li key={paso} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0 text-dorado" /> {paso}
                </li>
              ))}
            </ul>
            <Button size="lg" className={`mt-10 ${CTA_DORADO}`} onClick={() => onCotizar()}>
              Iniciá sesión para cotizar tu evento <ArrowRight className="size-5" />
            </Button>
            <p className="mt-3 text-xs text-crema/60">
              Los precios solo se muestran a clientes registrados.
            </p>
          </div>

          <div id="ubicacion" className="scroll-mt-20">
            <p className="text-sm font-semibold tracking-[0.2em] text-dorado-claro uppercase">
              Cómo llegar
            </p>
            <p className="mt-2 flex items-center gap-2 text-lg">
              <MapPin className="size-5 shrink-0 text-dorado" />
              {UBICACION.direccion} · {UBICACION.localidad}
            </p>
            <a
              href={UBICACION.mapaUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Abrir ${UBICACION.direccion}, ${UBICACION.localidad} en Google Maps`}
              className="mt-4 block aspect-[4/3] overflow-hidden rounded-2xl shadow-lg ring-1 ring-crema/15"
            >
              <iframe
                src={UBICACION.mapaEmbedUrl}
                title={`Mapa de ${UBICACION.direccion}`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                tabIndex={-1}
                className="pointer-events-none size-full border-0"
              />
            </a>
          </div>
        </div>
      </section>
      <FiloDorado />

      <footer className="bg-bordo-oscuro text-crema/80">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-3">
            <Logo claro />
            {/* Reconocimiento al equipo que desarrolla y mantiene el sistema. */}
            <span className="inline-flex items-center gap-1.5 text-xs text-crema/50">
              Powered by
              <span className="inline-flex items-center gap-1 font-semibold tracking-wide text-crema/80">
                <ConfluensMarca />
                Confluens
              </span>
            </span>
          </div>
          <div className="flex flex-col gap-3 text-sm">
            <a
              href={INSTAGRAM.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 hover:text-crema"
            >
              <Share2 className="size-4 text-dorado" />
              {INSTAGRAM.usuario} en Instagram
            </a>
          </div>
        </div>
        <div className="border-t border-crema/10">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-xs text-crema/50 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-col gap-0.5">
              <span>
                © 2026 {EMPRESA.razonSocial} · CUIT {EMPRESA.cuit}
              </span>
              <span>{EMPRESA.domicilio}</span>
              {CONTACTO.email && (
                <a href={`mailto:${CONTACTO.email}`} className="hover:text-crema">
                  {CONTACTO.email}
                </a>
              )}
            </div>
            {/* Los textos legales se leen en una ventana, sin salir de la landing. */}
            <div className="flex gap-4">
              <button
                type="button"
                onClick={() => setDocumentoLegal('terminos')}
                className="underline hover:text-crema"
              >
                Términos y condiciones
              </button>
              <button
                type="button"
                onClick={() => setDocumentoLegal('privacidad')}
                className="underline hover:text-crema"
              >
                Política de privacidad
              </button>
            </div>
          </div>
        </div>
      </footer>
      <Dialog.Root open={ampliadoAbierto} onOpenChange={setAmpliadoAbierto}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-bordo-oscuro/80 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-300 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:duration-500" />
          <Dialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-xl bg-card shadow-xl ease-out focus:outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=closed]:duration-300 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:duration-500">
            <Dialog.Close
              className="absolute top-3 right-3 z-10 grid size-9 place-items-center rounded-full bg-bordo-oscuro/70 text-crema hover:bg-bordo-oscuro"
              aria-label="Cerrar"
            >
              <X className="size-5" />
            </Dialog.Close>
            {formatoAmpliado && (
              <img
                src={fotoOptimizada(formatoAmpliado.fotoUrl, 1800)}
                alt={`Salón armado en formato ${formatoAmpliado.nombre}`}
                // Si la foto ya estaba en caché, onLoad puede no llegar a dispararse: se mira también al montar.
                ref={(img) => {
                  if (img?.complete && img.naturalWidth > 0) setFotoAmpliadaLista(true);
                }}
                onLoad={() => setFotoAmpliadaLista(true)}
                className={cn(
                  'max-h-[80vh] w-full object-contain transition-opacity duration-700',
                  fotoAmpliadaLista ? 'opacity-100' : 'opacity-0',
                )}
              />
            )}
            <Dialog.Title className="p-4 text-center font-serif text-xl font-semibold text-bordo">
              {formatoAmpliado?.nombre}
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Foto de un salón armado en este formato.
            </Dialog.Description>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <VentanaLegal documento={documentoLegal} onCambiarDocumento={setDocumentoLegal} />
    </main>
  );
}
