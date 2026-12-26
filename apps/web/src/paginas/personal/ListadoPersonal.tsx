import {
  esquemaRolPersonal,
  type EstadoDeConexion,
  MINUTOS_EN_LINEA,
  puedeAdministrarA,
  type RolPersonal,
  type Sesion,
  type Usuario,
  type UsuarioDelListado,
} from '@confluens/shared';
import { ArchiveRestore, Ban, KeyRound, Pencil } from 'lucide-react';
import { useState } from 'react';

import { ListadoConBajas } from '@/components/ListadoConBajas';
import { Cargando } from '@/components/PantallaDeCarga';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useCambiarEstadoUsuario, useUsuarios } from '@/hooks/use-usuarios';
import { ErrorApiCliente } from '@/lib/api';
import { haceCuanto } from '@/lib/formato';
import { NOMBRES_DE_ROL } from '@/lib/roles';
import { cn } from '@/lib/utils';
import { CLASES_SELECT } from '@/paginas/eventos/clases-select';

// Estado de conexión: la luz y su rótulo. El color no va solo: el rótulo también se lee.
const CONEXION: Record<EstadoDeConexion, { luz: string; etiqueta: string }> = {
  EnLinea: { luz: 'bg-emerald-500', etiqueta: 'En línea' },
  Ausente: { luz: 'bg-amber-400', etiqueta: 'Ausente' },
  SinSesion: { luz: 'bg-muted-foreground/40', etiqueta: 'Sin sesión' },
};

// Lo que dice el globito sobre la luz: cuánto hace de su última actividad.
function detalleDeConexion(usuario: UsuarioDelListado): string {
  if (usuario.conexion === 'SinSesion') return 'No tiene una sesión abierta';
  const hace = haceCuanto(new Date(usuario.ultimaActividad!));
  return usuario.conexion === 'EnLinea'
    ? `Activo ${hace}`
    : `Sesión abierta, sin actividad desde ${hace} (más de ${MINUTOS_EN_LINEA} min)`;
}

// dd/mm/aaaa en la hora local: la fecha larga no entra con los dados de baja abiertos.
function fechaDeAlta(usuario: UsuarioDelListado): string {
  return new Date(usuario.creadoEn).toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function LuzDeConexion({ usuario }: { usuario: UsuarioDelListado }) {
  const { luz, etiqueta } = CONEXION[usuario.conexion];
  return (
    <span className="inline-flex items-center gap-2" title={detalleDeConexion(usuario)}>
      <span className={cn('size-2.5 rounded-full', luz)} aria-hidden />
      <span className="text-xs">{etiqueta}</span>
    </span>
  );
}

// HU-31 del Sprint 4: los usuarios del personal con su correo, su rol y su fecha de alta, por rol y
// después por correo, con filtro por rol y los dados de baja en su propia lista. Los clientes no aparecen: están en Clientes.
// HU-30 y HU-31 del backlog (Sprint 5): cada fila se modifica, se da de baja o se reactiva, y el ADM
// le carga una contraseña nueva. Las acciones que la sesión no puede hacer no se muestran: el GG no
// toca a un ADM, nadie se da de baja a sí mismo y la contraseña de otro solo la cambia el ADM. La API
// aplica las mismas reglas, más la de que siempre quede un GG y un ADM activos.
export function ListadoPersonal({
  sesion,
  onModificar,
  onCambiarContrasena,
}: {
  sesion: Sesion;
  onModificar: (usuario: Usuario) => void;
  onCambiarContrasena: (usuario: Usuario) => void;
}) {
  const [rol, setRol] = useState<RolPersonal | undefined>(undefined);
  // Se refresca solo: la luz de conexión tiene que estar al día mientras se mira la pantalla.
  const { data: usuarios, isLoading, isError } = useUsuarios(rol, true);
  const activos = usuarios?.filter((u) => u.activo) ?? [];
  const dadosDeBaja = usuarios?.filter((u) => !u.activo) ?? [];
  const cambiarEstado = useCambiarEstadoUsuario();
  // El usuario cuya baja se está confirmando en su fila.
  const [aDarDeBaja, setADarDeBaja] = useState<number | null>(null);

  function cambiar(usuario: Usuario, activo: boolean) {
    cambiarEstado.mutate({ id: usuario.id, activo }, { onSettled: () => setADarDeBaja(null) });
  }

  function accionesDe(usuario: UsuarioDelListado) {
    const propio = usuario.id === sesion.id;
    const administra = puedeAdministrarA(sesion.rol, usuario.rol);
    return aDarDeBaja === usuario.id ? (
      <span className="inline-flex items-center gap-1.5 text-xs">
        ¿Dar de baja?
        <Button
          variant="destructive"
          size="sm"
          disabled={cambiarEstado.isPending}
          onClick={() => cambiar(usuario, false)}
        >
          Sí
        </Button>
        <Button variant="outline" size="sm" onClick={() => setADarDeBaja(null)}>
          No
        </Button>
      </span>
    ) : (
      <>
        {administra && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Modificar ${usuario.email}`}
            title="Modificar"
            onClick={() => onModificar(usuario)}
          >
            <Pencil />
          </Button>
        )}
        {sesion.rol === 'ADMINISTRADOR_SISTEMA' && !propio && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Cambiar la contraseña de ${usuario.email}`}
            title="Cambiar contraseña"
            onClick={() => onCambiarContrasena(usuario)}
          >
            <KeyRound />
          </Button>
        )}
        {administra && !propio && (
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={cambiarEstado.isPending}
            aria-label={
              usuario.activo ? `Dar de baja a ${usuario.email}` : `Reactivar a ${usuario.email}`
            }
            title={usuario.activo ? 'Dar de baja' : 'Reactivar'}
            onClick={() => {
              cambiarEstado.reset();
              if (usuario.activo) setADarDeBaja(usuario.id);
              else cambiar(usuario, true);
            }}
          >
            {usuario.activo ? <Ban /> : <ArchiveRestore />}
          </Button>
        )}
      </>
    );
  }

  return (
    <div className="space-y-3">
      {isLoading && <Cargando texto="Cargando…" />}
      {isError && (
        <p className="text-sm text-destructive">No se pudo cargar el listado del personal.</p>
      )}
      {cambiarEstado.isError && (
        <p className="text-sm text-destructive">
          {cambiarEstado.error instanceof ErrorApiCliente
            ? cambiarEstado.error.message
            : 'No se pudo cambiar el estado del usuario.'}
        </p>
      )}
      {/* Queda montado mientras carga otro rol: no se pierden el filtro ni la lista abierta. */}
      <ListadoConBajas
        id="personal"
        titulo="Usuarios del personal"
        bajasAngostas
        aviso="Al dar de baja a un usuario se cierran sus sesiones y no puede volver a entrar hasta que se lo reactive."
        filtros={
          <div className="w-56 space-y-1.5">
            <Label htmlFor="personal-filtro-rol">Rol</Label>
            <select
              id="personal-filtro-rol"
              className={CLASES_SELECT}
              value={rol ?? ''}
              onChange={(e) => setRol(e.target.value ? (e.target.value as RolPersonal) : undefined)}
            >
              <option value="">Todos los roles</option>
              {esquemaRolPersonal.options.map((opcion) => (
                <option key={opcion} value={opcion}>
                  {NOMBRES_DE_ROL[opcion]}
                </option>
              ))}
            </select>
          </div>
        }
        cantidadDeBajas={dadosDeBaja.length}
        dadosDeBaja={
          dadosDeBaja.length > 0 ? (
            <ul className="divide-y rounded-lg border">
              {dadosDeBaja.map((usuario) => (
                <li
                  key={usuario.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-muted-foreground"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{usuario.email}</p>
                    <p className="text-xs">
                      {NOMBRES_DE_ROL[usuario.rol]} · Alta {fechaDeAlta(usuario)}
                    </p>
                  </div>
                  <div className="shrink-0">{accionesDe(usuario)}</div>
                </li>
              ))}
            </ul>
          ) : (
            usuarios && (
              <p className="text-sm text-muted-foreground">
                {rol
                  ? 'No hay usuarios dados de baja con ese rol.'
                  : 'No hay usuarios dados de baja.'}
              </p>
            )
          )
        }
      >
        {usuarios && activos.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {rol
              ? 'No hay usuarios activos con ese rol.'
              : usuarios.length > 0
                ? 'No hay usuarios activos.'
                : 'Todavía no hay usuarios del personal.'}
          </p>
        )}
        {activos.length > 0 && (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[0.65rem] tracking-[0.15em] text-muted-foreground uppercase">
                  <th className="px-3 py-2 font-semibold">Correo</th>
                  <th className="px-3 py-2 font-semibold">Rol</th>
                  <th className="px-3 py-2 font-semibold">Conexión</th>
                  <th className="px-3 py-2 font-semibold">Alta</th>
                  <th className="px-3 py-2">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {activos.map((usuario) => (
                  <tr key={usuario.id}>
                    <td className="px-3 py-2.5 font-medium xl:wrap-anywhere">
                      {/* Si no entra en un renglón, se corta antes de la arroba. */}
                      {usuario.email.split('@')[0]}
                      <wbr />@{usuario.email.split('@')[1]}
                      {usuario.id === sesion.id && (
                        <span className="ml-1 inline-block text-xs font-normal">(vos)</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{NOMBRES_DE_ROL[usuario.rol]}</td>
                    <td className="px-3 py-2.5">
                      <LuzDeConexion usuario={usuario} />
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{fechaDeAlta(usuario)}</td>
                    <td className="px-1 py-1 text-right whitespace-nowrap">
                      {accionesDe(usuario)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ListadoConBajas>
    </div>
  );
}
