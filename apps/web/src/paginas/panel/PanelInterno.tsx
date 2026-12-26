import {
  puedePublicarEnLanding,
  veSeccion,
  type SeccionConfiguracion,
  type Sesion,
} from '@confluens/shared';
import {
  Building2,
  CalendarDays,
  ChartColumn,
  CreditCard,
  Globe,
  History,
  Images,
  Inbox,
  List,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  UserRound,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { ConfirmarSalida } from '@/components/ConfirmarSalida';
import { LogoConfluens } from '@/components/LogoConfluens';
import { Button } from '@/components/ui/button';
import { useCerrarSesion } from '@/hooks/use-sesion';
import { abrirSitioPublico, enLaAppInstalada, useEtiquetasDeLaApp } from '@/lib/app-instalable';
import { NOMBRES_DE_ROL } from '@/lib/roles';
import { cn } from '@/lib/utils';
import { ListadoClientes } from '@/paginas/clientes/ListadoClientes';
import { Agenda } from '@/paginas/eventos/Agenda';
import { leerDiaEnLaAgenda } from '@/paginas/eventos/dia-en-la-agenda';
import { RegistrarMedioPago } from '@/paginas/medios-pago/RegistrarMedioPago';
import { Auditoria } from '@/paginas/auditoria/Auditoria';
import { BotonAvisos } from '@/paginas/panel/AvisoConsultasNuevas';
import { ponerInsignia, useConsultasNuevas } from '@/paginas/panel/avisos-de-consultas';
import { BotonCambiarMiContrasena } from '@/paginas/panel/CambiarMiContrasena';
import { Personal } from '@/paginas/personal/Personal';
import { AdministrarLanding } from '@/paginas/salones/AdministrarLanding';
import { ConsultarSalones } from '@/paginas/salones/ConsultarSalones';
import { ListadoConsultas } from '@/paginas/presupuestos/ListadoConsultas';
import { ReporteIngresos } from '@/paginas/reportes/ReporteIngresos';
import { RegistrarServicio } from '@/paginas/servicios/RegistrarServicio';

type Pestania = 'agenda' | 'eventos' | 'consultas' | 'clientes' | 'configuracion' | 'cuenta';

// La agenda va primero: es la pestaña de inicio del panel (decisión de Franco, 16/10/2026).
const PESTANIAS: { valor: Pestania; texto: string; icono: typeof Inbox; bajada: string }[] = [
  {
    valor: 'agenda',
    texto: 'Agenda',
    icono: CalendarDays,
    bajada: 'Calendario de eventos por mes, semana y día, con filtros por salón y por estado.',
  },
  {
    valor: 'eventos',
    texto: 'Eventos',
    icono: List,
    bajada:
      'Los eventos por mes, del próximo al más lejano (los pasados al final), con filtros por salón y por estado.',
  },
  {
    valor: 'consultas',
    texto: 'Consultas',
    icono: Inbox,
    bajada: 'Presupuestos pedidos por los clientes que todavía no se confirmaron.',
  },
  {
    valor: 'clientes',
    texto: 'Clientes',
    icono: Users,
    bajada: 'Clientes registrados y cargados por el equipo.',
  },
  {
    valor: 'configuracion',
    texto: 'Configuración de negocio',
    icono: Settings,
    bajada: 'Salones, servicios, medios de pago y contenido publicado en la landing.',
  },
  {
    valor: 'cuenta',
    texto: 'Mi cuenta',
    icono: UserRound,
    bajada: 'Datos de la cuenta con la que iniciaste sesión.',
  },
];

// Las secciones de la configuración, agrupadas como en el sidebar.
const GRUPOS_DE_CONFIGURACION: {
  titulo: string;
  secciones: { valor: SeccionConfiguracion; texto: string; icono: typeof Inbox }[];
}[] = [
  { titulo: 'Negocio', secciones: [{ valor: 'salones', texto: 'Salones', icono: Building2 }] },
  {
    titulo: 'Catálogo',
    secciones: [{ valor: 'servicios', texto: 'Servicios y precios', icono: UtensilsCrossed }],
  },
  {
    titulo: 'Cobros',
    secciones: [{ valor: 'medios', texto: 'Medios de pago', icono: CreditCard }],
  },
  {
    titulo: 'Sitio web',
    secciones: [{ valor: 'landing', texto: 'Landing y fotos', icono: Images }],
  },
  {
    titulo: 'Equipo',
    secciones: [
      { valor: 'personal', texto: 'Personal', icono: ShieldCheck },
      { valor: 'auditoria', texto: 'Auditoría', icono: History },
    ],
  },
  // HU-21 del backlog: solo el GG y el ADM (veSeccion la oculta al resto).
  {
    titulo: 'Gerencia',
    secciones: [{ valor: 'reportes', texto: 'Reporte de ingresos', icono: ChartColumn }],
  },
];

// Todo lo que se consulta o se carga del catálogo: salones (HU-03), servicios (HU-02), medios de pago
// (HU-19), el contenido de la landing (HU-08) y el personal (HU-30 y HU-31 del Sprint 4). Cada
// sección se elige desde el sidebar de la izquierda; en pantallas angostas el sidebar va arriba.
//
// Cada rol ve solo sus secciones (HU-56 del backlog, dominio.md «Configuración de negocio por rol»);
// la matriz vive en shared y la API también rechaza con 403 lo que el rol no puede hacer.
function ConfiguracionDeNegocio({ sesion }: { sesion: Sesion }) {
  const rol = sesion.rol;
  const [seccion, setSeccion] = useState<SeccionConfiguracion>('servicios');
  const grupos = GRUPOS_DE_CONFIGURACION.map((grupo) => ({
    ...grupo,
    secciones: grupo.secciones.filter(({ valor }) => veSeccion(rol, valor)),
  })).filter(({ secciones }) => secciones.length > 0);
  return (
    <div className="grid gap-5 md:grid-cols-[15rem_minmax(0,1fr)] md:items-start">
      {/* top-32: deja libre el encabezado fijo del panel con sus pestañas. */}
      <nav
        aria-label="Secciones de la configuración"
        className="space-y-4 rounded-xl bg-card p-2 ring-1 ring-border md:sticky md:top-32"
      >
        {grupos.map(({ titulo, secciones }) => (
          <div key={titulo} className="space-y-1">
            <p className="px-3 pt-2 text-[0.65rem] font-semibold tracking-[0.15em] text-dorado-texto uppercase">
              {titulo}
            </p>
            {secciones.map(({ valor, texto, icono: Icono }) => (
              <button
                key={valor}
                type="button"
                aria-current={seccion === valor ? 'page' : undefined}
                onClick={() => setSeccion(valor)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
                  seccion === valor ? 'bg-secondary text-bordo' : 'text-foreground hover:bg-muted',
                )}
              >
                <Icono className="size-4 shrink-0" /> {texto}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="min-w-0 rounded-xl bg-card ring-1 ring-border">
        {seccion === 'salones' && veSeccion(rol, 'salones') && <ConsultarSalones />}
        {seccion === 'servicios' && veSeccion(rol, 'servicios') && <RegistrarServicio />}
        {seccion === 'medios' && veSeccion(rol, 'medios') && <RegistrarMedioPago />}
        {seccion === 'landing' && veSeccion(rol, 'landing') && (
          <AdministrarLanding puedePublicar={puedePublicarEnLanding(rol)} />
        )}
        {seccion === 'personal' && veSeccion(rol, 'personal') && <Personal sesion={sesion} />}
        {seccion === 'auditoria' && veSeccion(rol, 'auditoria') && <Auditoria />}
        {seccion === 'reportes' && veSeccion(rol, 'reportes') && <ReporteIngresos />}
      </div>
    </div>
  );
}

function MiCuenta({ sesion, onCerrarSesion }: { sesion: Sesion; onCerrarSesion: () => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="rounded-xl bg-card p-6 ring-1 ring-border">
        <div className="flex items-center gap-4">
          <span className="flex size-12 items-center justify-center rounded-full bg-bordo font-serif text-lg text-crema uppercase">
            {sesion.email.slice(0, 2)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium">{sesion.email}</p>
            <p className="text-sm text-muted-foreground">{NOMBRES_DE_ROL[sesion.rol]}</p>
          </div>
        </div>
        <dl className="mt-6 space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="truncate">{sesion.email}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Rol</dt>
            <dd>{NOMBRES_DE_ROL[sesion.rol]}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Sesión</dt>
            <dd>Se cierra sola tras 2 horas sin actividad</dd>
          </div>
        </dl>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={onCerrarSesion}>
            <LogOut /> Cerrar sesión
          </Button>
          <BotonCambiarMiContrasena />
        </div>
      </section>
    </div>
  );
}

const CLAVE_MODO_OSCURO = 'confluens.panel.modoOscuro';

function leerModoOscuro() {
  try {
    return localStorage.getItem(CLAVE_MODO_OSCURO) === '1';
  } catch {
    return false;
  }
}

// Prueba de modo oscuro, solo para el panel: la clase va en <html> para que alcance también a los
// diálogos y menús, que Radix monta fuera del panel, y se saca al salir para no oscurecer la landing.
function useModoOscuro() {
  const [oscuro, setOscuro] = useState(leerModoOscuro);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', oscuro);
    try {
      localStorage.setItem(CLAVE_MODO_OSCURO, oscuro ? '1' : '0');
    } catch {
      // Sin almacenamiento la preferencia dura hasta recargar.
    }
    return () => document.documentElement.classList.remove('dark');
  }, [oscuro]);
  return [oscuro, () => setOscuro((valor) => !valor)] as const;
}

// Panel interno: una sola vista para todo el personal, con todo lo implementado en seis pestañas.
// Por ahora todos los roles ven las mismas pestañas; qué ve cada uno se revisa más adelante, y
// mientras tanto los permisos los aplica la API. Cada pestaña es una ruta: /admin/<pestaña>.
export function PanelInterno({ sesion }: { sesion: Sesion }) {
  const navigate = useNavigate();
  const cerrarSesion = useCerrarSesion();
  const pestania = useParams()['pestania'] as Pestania | undefined;
  const { key: navegacion } = useLocation();
  const [parametros] = useSearchParams();
  const diaEnLaAgenda = leerDiaEnLaAgenda(parametros);
  const activa = PESTANIAS.find((p) => p.valor === pestania);
  const [oscuro, alternarModoOscuro] = useModoOscuro();
  const consultasNuevas = useConsultasNuevas(sesion.id);

  // Marca el <html> mientras se está en el panel (ver index.css: sin scroll suave).
  useEffect(() => {
    document.documentElement.classList.add('panel-interno');
    return () => document.documentElement.classList.remove('panel-interno');
  }, []);

  useEtiquetasDeLaApp();

  // El ícono de la pestaña: el sitio público lleva el de Los Abuelos y el panel, el de Confluens.
  useEffect(() => {
    const icono = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icono) return;
    const delSitio = icono.getAttribute('href');
    icono.setAttribute('href', '/confluens-isotipo.png');
    return () => {
      if (delSitio) icono.setAttribute('href', delSitio);
    };
  }, []);

  // En el navegador, primero se sale a la landing y después se cierra la sesión: si fuera al revés,
  // la ruta /admin se quedaría sin sesión y redirigiría al login del personal. En la app instalada
  // sí se queda en /admin, que muestra el login: la landing queda afuera de la app.
  const [confirmandoSalida, setConfirmandoSalida] = useState(false);
  function salir() {
    setConfirmandoSalida(false);
    ponerInsignia(0);
    if (!enLaAppInstalada()) navigate('/');
    cerrarSesion.mutate();
  }

  // /admin sin pestaña, o con una que no existe, abre la agenda.
  if (!activa) return <Navigate to="/admin/agenda" replace />;

  return (
    <div className="fondo-papel min-h-screen text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-papel/90 backdrop-blur print:hidden">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between gap-4 px-4 sm:px-6">
          {/* El logo vuelve al inicio del panel, que es la agenda. */}
          <button
            type="button"
            onClick={() => navigate('/admin/agenda')}
            aria-label="Ir a la agenda"
            className="rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <LogoConfluens compacto />
          </button>
          <div className="flex items-center gap-2 text-sm">
            <span className="hidden text-muted-foreground sm:inline">{sesion.email}</span>
            <BotonAvisos
              nuevas={consultasNuevas}
              onVerConsultas={() => navigate('/admin/consultas')}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={alternarModoOscuro}
              aria-label={oscuro ? 'Usar modo claro' : 'Usar modo oscuro'}
              title={oscuro ? 'Modo claro' : 'Modo oscuro'}
            >
              {oscuro ? <Sun /> : <Moon />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => abrirSitioPublico(() => navigate('/'))}
            >
              <Globe /> Ver la landing
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmandoSalida(true)}
              disabled={cerrarSesion.isPending}
            >
              <LogOut /> Salir
            </Button>
          </div>
        </div>
        {/* overflow-y-hidden: el -mb-px de las pestañas dejaba el contenido 1px más alto que la
            barra y aparecía una barra de scroll vertical. En pantallas angostas se sigue pudiendo
            deslizar de costado, sin mostrar la barra. */}
        <nav
          className="mx-auto flex max-w-[90rem] gap-1 overflow-x-auto overflow-y-hidden px-4 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden"
          role="tablist"
        >
          {PESTANIAS.map(({ valor, texto, icono: Icono }) => (
            <button
              key={valor}
              type="button"
              role="tab"
              aria-selected={pestania === valor}
              onClick={() => navigate(`/admin/${valor}`)}
              className={cn(
                '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                pestania === valor
                  ? 'border-bordo text-bordo'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <Icono className="size-4" /> {texto}
              {valor === 'consultas' && consultasNuevas > 0 && (
                <span
                  className="rounded-full bg-destructive px-1.5 text-[0.65rem] leading-4 font-bold text-white"
                  aria-label={`${consultasNuevas} nuevas`}
                >
                  {consultasNuevas}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {/* 90rem y no el max-w-6xl del sitio público: la tabla de consultas es la pantalla más ancha
          del panel y con 72rem no entraba sin scroll horizontal. El encabezado y las pestañas usan
          el mismo ancho para que el borde inferior de la pestaña activa siga alineado con el
          contenido. */}
      <main className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 print:max-w-none print:p-0">
        <div className="mb-6 print:hidden">
          <h1 className="text-2xl font-semibold text-bordo">{activa.texto}</h1>
          <p className="text-sm text-muted-foreground">{activa.bajada}</p>
        </div>
        {/* La key separa el estado de las dos pestañas: cada una conserva sus propios filtros y el
            evento abierto en una no aparece en la otra. */}
        {/* Con un día pedido («Ver en la agenda» desde la cuenta del evento) la key cambia en cada
            navegación: si el botón se tocó desde un evento abierto dentro de la misma agenda, la
            agenda se vuelve a montar, cierra el detalle y abre ese día. */}
        {pestania === 'agenda' && (
          <Agenda
            key={diaEnLaAgenda ? `agenda-${navegacion}` : 'agenda'}
            vista="calendario"
            diaInicial={diaEnLaAgenda}
            reinicio={navegacion}
          />
        )}
        {pestania === 'eventos' && <Agenda key="eventos" vista="lista" reinicio={navegacion} />}
        {pestania === 'consultas' && <ListadoConsultas reinicio={navegacion} />}
        {pestania === 'clientes' && <ListadoClientes reinicio={navegacion} />}
        {pestania === 'configuracion' && <ConfiguracionDeNegocio sesion={sesion} />}
        {pestania === 'cuenta' && (
          <MiCuenta sesion={sesion} onCerrarSesion={() => setConfirmandoSalida(true)} />
        )}
      </main>
      <ConfirmarSalida
        abierto={confirmandoSalida}
        onCambiarAbierto={setConfirmandoSalida}
        saliendo={cerrarSesion.isPending}
        onConfirmar={salir}
      />
    </div>
  );
}
