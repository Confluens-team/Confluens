import type { Sesion } from '@confluens/shared';
import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useOutletContext,
  useSearchParams,
} from 'react-router';

import { ConfirmarSalida } from '@/components/ConfirmarSalida';
import { EncabezadoSitio } from '@/components/EncabezadoSitio';
import { PantallaDeCarga } from '@/components/PantallaDeCarga';
import { useCerrarSesion, useSesion } from '@/hooks/use-sesion';
import { AccesoCliente } from '@/paginas/auth/AccesoCliente';
import { IniciarSesion } from '@/paginas/auth/IniciarSesion';
import { OlvideContrasena } from '@/paginas/auth/OlvideContrasena';
import { RestablecerContrasena } from '@/paginas/auth/RestablecerContrasena';
import { VerificarCelular } from '@/paginas/auth/VerificarCelular';
import { PanelInterno } from '@/paginas/panel/PanelInterno';
import { CotizarEvento, type ResultadoCotizacion } from '@/paginas/presupuestos/CotizarEvento';
import { abrirSitioPublico, enLaAppInstalada, useEtiquetasDeLaApp } from '@/lib/app-instalable';
import { leerDestino, olvidarDestino, recordarDestino } from '@/lib/destino-tras-ingreso';
import { ConsultaRecibida } from '@/paginas/presupuestos/ConsultaRecibida';
import { PresupuestoEstimado } from '@/paginas/presupuestos/PresupuestoEstimado';
import { Landing } from '@/paginas/solicitudes/Landing';

// Rutas de la web (ADR 0005, reemplaza a la 0002):
//   /             landing pública
//   /cotizar      cotizador del cliente registrado (?salon=<id> lo preselecciona)
//   /presupuesto  presupuesto recién generado (viaja en el state de la navegación)
//   /verificar-celular  código para verificar el celular del cliente (ADR 0015); mientras no lo
//                 verifica, cualquier otra ruta lo trae acá
//   /acceso       login del personal (en la app instalada, el login se muestra en /admin)
//   /olvide-contrasena       pide el enlace para restablecer la contraseña (cliente y personal)
//   /restablecer-contrasena  pantalla del enlace del correo (?token=)
//   /admin/:tab   panel interno, el mismo para todo el personal (consultas, agenda, clientes,
//                 catalogo, cuenta)
// Las rutas son solo de navegación: los permisos reales los aplica la API.

const esPersonal = (sesion: Sesion | null | undefined): sesion is Sesion =>
  !!sesion && sesion.rol !== 'CLIENTE';

// Todo el personal entra a la misma vista. Qué ve cada rol se revisa más adelante; mientras tanto,
// los permisos los sigue aplicando la API.
const INICIO_DEL_PERSONAL = '/admin';

// Cada navegación arranca arriba de la página, como antes con irA().
function VolverArriba() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Sin return: en algunos navegadores scrollTo devuelve una promesa, y React tomaría eso como
    // la función de limpieza del efecto.
    window.scrollTo({ top: 0 });
  }, [pathname]);
  return null;
}

// Canal público: encabezado del sitio, la pantalla de la ruta y el modal de acceso del cliente.
function SitioPublico({ sesionCliente }: { sesionCliente: Sesion | null }) {
  const navigate = useNavigate();
  const location = useLocation();
  const cerrarSesion = useCerrarSesion();
  // Modal de acceso con el salón desde el que se abrió (criterio 3 de HU-07).
  const [acceso, setAcceso] = useState<{ abierto: boolean; salonId?: number }>({
    abierto: false,
  });

  // /cotizar sin sesión de cliente redirige acá con el pedido de acceso en el state: el modal
  // también se abre por eso, y al cerrarlo se limpia el state.
  const pedido = location.state as { pedirAcceso?: boolean; salonId?: number } | null;
  const accesoAbierto = acceso.abierto || !!pedido?.pedirAcceso;
  const salonDelAcceso = acceso.abierto ? acceso.salonId : pedido?.salonId;
  function cerrarAcceso() {
    setAcceso({ abierto: false });
    olvidarDestino();
    if (pedido?.pedirAcceso) navigate(location.pathname, { replace: true, state: null });
  }

  const rutaCotizar = (salonId?: number) => (salonId ? `/cotizar?salon=${salonId}` : '/cotizar');
  const irACotizar = (salonId?: number) => navigate(rutaCotizar(salonId));

  // Con el acceso abierto se recuerda a dónde va después de ingresar: si tiene que verificar el
  // celular, la verificación lo lleva ahí al terminar (lib/destino-tras-ingreso.ts).
  useEffect(() => {
    if (accesoAbierto) recordarDestino(rutaCotizar(salonDelAcceso));
  }, [accesoAbierto, salonDelAcceso]);

  // "Consultá para hacer tu evento": con la sesión del cliente va directo al cotizador; si no,
  // abre el modal y sigue al cotizador al ingresar.
  function cotizar(salonId?: number) {
    if (sesionCliente) irACotizar(salonId);
    else setAcceso({ abierto: true, salonId });
  }

  // «Salir» (reunión con el cliente, 05/11/2026). Primero se va a la landing y recién con la landing
  // en pantalla se cierra la sesión (el efecto de abajo): si la sesión se vaciaba con /cotizar todavía
  // montado, esa ruta redirigía con el pedido de acceso y abría el registro, como si no hubiera
  // salido. En el cotizador la consulta a medio armar se pierde, así que se pide confirmarlo.
  const saliendo = (location.state as { salir?: boolean } | null)?.salir === true;
  const { mutate: cerrar } = cerrarSesion;
  useEffect(() => {
    if (!saliendo) return;
    cerrar();
    navigate('/', { replace: true, state: null });
  }, [saliendo, cerrar, navigate]);

  // Antes de salir se pide confirmarlo (13/12/2026); en el cotizador, además, avisa que la consulta
  // a medio armar se pierde.
  const [confirmandoSalida, setConfirmandoSalida] = useState(false);
  function salir() {
    setConfirmandoSalida(false);
    navigate('/', { replace: true, state: { salir: true } });
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <EncabezadoSitio
        enLanding={location.pathname === '/'}
        sesionCliente={sesionCliente}
        onInicio={() => navigate('/')}
        onCotizar={() => cotizar()}
        onCerrarSesion={() => setConfirmandoSalida(true)}
      />
      <ConfirmarSalida
        abierto={confirmandoSalida}
        onCambiarAbierto={setConfirmandoSalida}
        aviso={
          location.pathname === '/cotizar'
            ? 'Tu consulta todavía no se completó y se va a perder.'
            : null
        }
        onConfirmar={salir}
      />
      <Outlet context={{ cotizar }} />
      <AccesoCliente
        abierto={accesoAbierto}
        onCerrar={cerrarAcceso}
        onIngreso={(sesion) => {
          setAcceso({ abierto: false });
          // ADR 0015: con el celular sin verificar no se navega acá; la verificación lo lleva al
          // destino recordado al terminar. Navegar en este momento pisaba ese destino.
          if (sesion.celularVerificado === false) return;
          olvidarDestino();
          irACotizar(salonDelAcceso);
        }}
        onOlvido={() => {
          cerrarAcceso();
          navigate('/olvide-contrasena');
        }}
      />
    </div>
  );
}

function RutaCotizar({ sesionCliente }: { sesionCliente: Sesion | null }) {
  const navigate = useNavigate();
  const [parametros] = useSearchParams();
  const salonId = Number(parametros.get('salon')) || undefined;

  if (!sesionCliente) return <Navigate to="/" replace state={{ pedirAcceso: true, salonId }} />;
  return (
    <CotizarEvento
      key={salonId ?? 'sin-salon'}
      salonInicialId={salonId}
      onGenerado={(resultado) => navigate('/presupuesto', { state: resultado })}
    />
  );
}

// El presupuesto generado (o la consulta social enviada, ADR 0008) no se vuelve a pedir a la API:
// llega en el state de la navegación. Si se entra directo (o se recarga), no hay nada que mostrar y
// se vuelve al cotizador.
function RutaPresupuesto({ sesionCliente }: { sesionCliente: Sesion | null }) {
  const navigate = useNavigate();
  const resultado = useLocation().state as ResultadoCotizacion | null;

  if (!sesionCliente || !resultado) return <Navigate to="/cotizar" replace />;
  if (resultado.tipo === 'Social') {
    return (
      <ConsultaRecibida
        resultado={resultado}
        onOtra={() => navigate('/cotizar')}
        onInicio={() => navigate('/')}
      />
    );
  }
  return (
    <PresupuestoEstimado
      resultado={resultado}
      onOtro={() => navigate('/cotizar')}
      onInicio={() => navigate('/')}
    />
  );
}

function RutaLanding() {
  // cotizar() viene de SitioPublico por el <Outlet>: es el que sabe abrir el modal de acceso.
  const { cotizar } = useOutletContext<{ cotizar: (salonId?: number) => void }>();
  // La landing no enlaza al login del personal: se entra escribiendo /acceso.
  return <Landing onCotizar={cotizar} />;
}

function RutaAcceso({ sesion }: { sesion: Sesion | null | undefined }) {
  // Con la sesión del personal ya iniciada (también justo después del login) va a su panel.
  if (esPersonal(sesion)) return <Navigate to={INICIO_DEL_PERSONAL} replace />;
  return <AccesoDelPersonal />;
}

// Login del personal. En /acceso y, en la app instalada, también en /admin sin sesión: la app es
// solo el panel (scope /admin), así que al salir o al vencerse la sesión el login aparece ahí
// mismo en lugar de llevar a una ruta que queda afuera de la app.
function AccesoDelPersonal() {
  const navigate = useNavigate();
  useEtiquetasDeLaApp();
  return (
    <div className="fondo-papel relative isolate flex min-h-screen flex-col text-foreground">
      {/* Corrientes que confluyen en el formulario, por el nombre del sistema. Baja 72px de más para
          que el centro del dibujo quede detrás de la tarjeta, que está debajo del botón. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 -bottom-18 -z-10 bg-[url(/fondo-confluencia.svg)] bg-cover bg-center"
      />
      <div className="flex justify-start px-4 pt-4 sm:px-6 sm:pt-6">
        <button
          type="button"
          className="group inline-flex h-12 items-center gap-3 rounded-full border border-dorado bg-papel pr-5 pl-1.5 text-sm font-medium text-bordo shadow-md transition-all outline-none hover:border-bordo hover:bg-bordo hover:text-crema hover:shadow-lg focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-base"
          onClick={() => abrirSitioPublico(() => navigate('/'))}
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-bordo text-crema transition-colors group-hover:bg-dorado-claro group-hover:text-bordo-oscuro">
            <ArrowLeft
              aria-hidden
              className="size-5 transition-transform motion-safe:group-hover:-translate-x-0.5"
            />
          </span>
          Volver al sitio público
        </button>
      </div>
      <IniciarSesion />
    </div>
  );
}

// Se llega desde el login del cliente (modal de la landing) o del personal (/acceso): "Volver"
// regresa a la pantalla anterior, o a la landing si se entró directo.
function volverOInicio(navigate: ReturnType<typeof useNavigate>) {
  if (window.history.state?.idx > 0) navigate(-1);
  else navigate('/');
}

function RutaOlvideContrasena() {
  const navigate = useNavigate();
  return <OlvideContrasena onVolver={() => volverOInicio(navigate)} />;
}

// Con la contraseña nueva queda la sesión iniciada: el cliente vuelve a la landing y el personal
// entra a su panel.
function RutaRestablecerContrasena() {
  const navigate = useNavigate();
  const [parametros] = useSearchParams();
  return (
    <RestablecerContrasena
      token={parametros.get('token')}
      onListo={(sesion) =>
        navigate(esPersonal(sesion) ? INICIO_DEL_PERSONAL : '/', { replace: true })
      }
      onPedirOtro={() => navigate('/olvide-contrasena', { replace: true })}
      onVolver={() => navigate('/')}
    />
  );
}

// ADR 0015: el cliente con el celular sin verificar tiene su propia ruta, /verificar-celular, y
// cualquier otra lo manda ahí recordando a dónde iba (por ejemplo /cotizar?salon=2). Al verificarlo,
// la sesión en cache cambia y esta ruta lo lleva a donde iba. «Salir» solo cierra la sesión: sin
// sesión, esta misma ruta lo devuelve a la landing. Esperar al onSuccess de cerrar() para navegar no
// servía: al vaciarse la sesión la pantalla se desmontaba antes y la navegación nunca ocurría.
const RUTA_VERIFICAR_CELULAR = '/verificar-celular';

function PedirVerificacion() {
  const { pathname, search } = useLocation();
  // Si ingresó desde el acceso del sitio («Cotizá»), va a donde iba el acceso y no a la landing.
  const volverA = leerDestino() ?? pathname + search;
  return <Navigate to={RUTA_VERIFICAR_CELULAR} replace state={{ volverA }} />;
}

function RutaVerificarCelular({ sesionCliente }: { sesionCliente: Sesion | null }) {
  const volverA = (useLocation().state as { volverA?: string } | null)?.volverA;
  const { mutate: cerrar } = useCerrarSesion();
  const pendiente = sesionCliente?.celularVerificado === false;
  // Verificó (o salió): el destino recordado ya se usó.
  useEffect(() => {
    if (!pendiente) olvidarDestino();
  }, [pendiente]);

  if (!sesionCliente) return <Navigate to="/" replace />;
  if (sesionCliente.celularVerificado !== false) {
    return <Navigate to={volverA ?? '/cotizar'} replace />;
  }
  return <VerificarCelular onSalir={() => cerrar()} />;
}

export default function App() {
  const { data: sesion, isLoading } = useSesion();
  const { pathname } = useLocation();
  const sesionCliente = sesion?.rol === 'CLIENTE' ? sesion : null;

  // Mientras se resuelve GET /auth/yo no se sabe todavía si hay sesión: decidir la ruta antes
  // causaría un parpadeo (login → panel) en cada recarga para quien sí tiene sesión vigente.
  if (isLoading) return <PantallaDeCarga />;
  if (sesionCliente?.celularVerificado === false && pathname !== RUTA_VERIFICAR_CELULAR) {
    return <PedirVerificacion />;
  }

  return (
    <>
      <VolverArriba />
      <Routes>
        <Route element={<SitioPublico sesionCliente={sesionCliente} />}>
          <Route index element={<RutaLanding />} />
          <Route path="cotizar" element={<RutaCotizar sesionCliente={sesionCliente} />} />
          <Route path="presupuesto" element={<RutaPresupuesto sesionCliente={sesionCliente} />} />
        </Route>

        <Route
          path="verificar-celular"
          element={<RutaVerificarCelular sesionCliente={sesionCliente} />}
        />
        <Route path="acceso" element={<RutaAcceso sesion={sesion} />} />
        <Route path="olvide-contrasena" element={<RutaOlvideContrasena />} />
        <Route path="restablecer-contrasena" element={<RutaRestablecerContrasena />} />

        <Route
          path="admin/:pestania?"
          element={
            esPersonal(sesion) ? (
              <PanelInterno sesion={sesion} />
            ) : enLaAppInstalada() ? (
              <AccesoDelPersonal />
            ) : (
              <Navigate to="/acceso" replace />
            )
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
