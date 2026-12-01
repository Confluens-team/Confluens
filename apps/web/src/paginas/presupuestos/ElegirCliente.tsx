import { type ClienteConResumen, type CodigoPais, PAIS_POR_DEFECTO } from '@confluens/shared';
import { Check, Search, UserPlus, UserRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { EtiquetaCliente } from '@/components/EtiquetaCliente';
import { SelectorPais } from '@/components/SelectorPais';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useClientes } from '@/hooks/use-clientes';
import { ariaDeCampo, idDeError } from '@/lib/campo-accesible';
import { nombreCompleto } from '@/lib/formato';
import { ayudaDelCelular, ejemploDelCelular } from '@/lib/paises';

export interface DatosClienteNuevo {
  nombre: string;
  apellido: string;
  // El país del selector y el número nacional, como en el registro del cliente. El celular en
  // formato internacional lo arma telefonoInternacional al validar.
  pais: CodigoPais;
  telefono: string;
  correo: string;
}

// A quién va la consulta que carga el personal: un cliente que ya existe o uno nuevo.
export type ClienteElegido =
  { tipo: 'existente'; cliente: ClienteConResumen } | { tipo: 'nuevo'; datos: DatosClienteNuevo };

const CLIENTE_NUEVO_VACIO: DatosClienteNuevo = {
  nombre: '',
  apellido: '',
  pais: PAIS_POR_DEFECTO,
  telefono: '',
  correo: '',
};

// Lo que se escribió en el buscador pasa al campo que corresponde del cliente nuevo, para no
// tipearlo dos veces: un correo, un teléfono o, si no, el nombre. Un teléfono que empieza con +
// trae su propio código de país y manda sobre el selector.
function datosDesdeLaBusqueda(texto: string): DatosClienteNuevo {
  const limpio = texto.trim();
  if (limpio.includes('@')) return { ...CLIENTE_NUEVO_VACIO, correo: limpio };
  if (/^[+\d\s().-]+$/.test(limpio)) return { ...CLIENTE_NUEVO_VACIO, telefono: limpio };
  return { ...CLIENTE_NUEVO_VACIO, nombre: limpio };
}

// Cuántos resultados de la búsqueda se muestran: alcanza para elegir sin que la lista se coma la
// pantalla. Si no está, se sigue escribiendo.
const MAXIMO_RESULTADOS = 6;

function CampoClienteNuevo({
  id,
  etiqueta,
  error,
  ayuda,
  children,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  ayuda?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idDeError(id)} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// Primer paso de la consulta manual: buscar al cliente por nombre, apellido, correo, teléfono o
// etiqueta (la misma búsqueda del listado de clientes, HU-16) y elegirlo, o darlo de alta con su
// nombre, celular y correo si no está. El alta la hace la API junto con la consulta.
export function ElegirCliente({
  valor,
  onCambiar,
  errores,
}: {
  valor: ClienteElegido | null;
  onCambiar: (valor: ClienteElegido | null) => void;
  // Errores por campo: 'cliente' (no se eligió ninguno) y 'cliente.nombre', 'cliente.telefono'…
  errores: Record<string, string>;
}) {
  const [texto, setTexto] = useState('');
  const [busqueda, setBusqueda] = useState('');

  // Igual que el filtro de Consultas: se busca cuando se deja de escribir.
  useEffect(() => {
    const espera = setTimeout(() => setBusqueda(texto.trim()), 300);
    return () => clearTimeout(espera);
  }, [texto]);

  const clientes = useClientes({ busqueda });
  const resultados = busqueda ? (clientes.data ?? []).slice(0, MAXIMO_RESULTADOS) : [];

  if (valor?.tipo === 'existente') {
    const { cliente } = valor;
    return (
      <div className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-bordo bg-bordo/5 p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bordo text-crema">
          <Check className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {nombreCompleto(cliente)} <EtiquetaCliente etiqueta={cliente.etiqueta} />
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {cliente.correo} · {cliente.telefono}
          </p>
          <p className="text-xs text-muted-foreground">
            {cliente.usuarioId === null ? 'Sin cuenta' : 'Con cuenta'} ·{' '}
            {cliente.cantidadEventos === 1 ? '1 evento' : `${cliente.cantidadEventos} eventos`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => onCambiar(null)}>
          Cambiar
        </Button>
      </div>
    );
  }

  if (valor?.tipo === 'nuevo') {
    const { datos } = valor;
    const cambiar = <C extends keyof DatosClienteNuevo>(campo: C, nuevo: DatosClienteNuevo[C]) =>
      onCambiar({ tipo: 'nuevo', datos: { ...datos, [campo]: nuevo } });
    const error = (campo: Exclude<keyof DatosClienteNuevo, 'pais'>) => errores[`cliente.${campo}`];
    return (
      <div className="space-y-4 rounded-xl border-2 border-dashed border-dorado p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="inline-flex items-center gap-2 font-medium">
            <UserPlus className="size-4 text-dorado" /> Cliente nuevo
          </p>
          <Button variant="ghost" size="sm" onClick={() => onCambiar(null)}>
            <X /> Buscar uno existente
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoClienteNuevo
            id="nuevo-nombre"
            etiqueta="Nombre o razón social"
            error={error('nombre')}
          >
            <Input
              id="nuevo-nombre"
              autoFocus
              autoComplete="off"
              maxLength={100}
              value={datos.nombre}
              onChange={(e) => cambiar('nombre', e.target.value)}
              {...ariaDeCampo('nuevo-nombre', error('nombre'))}
            />
          </CampoClienteNuevo>
          <CampoClienteNuevo
            id="nuevo-apellido"
            etiqueta="Apellido (opcional)"
            error={error('apellido')}
            ayuda="Dejalo vacío si es una razón social."
          >
            <Input
              id="nuevo-apellido"
              autoComplete="off"
              maxLength={100}
              value={datos.apellido}
              onChange={(e) => cambiar('apellido', e.target.value)}
              {...ariaDeCampo('nuevo-apellido', error('apellido'), 'nuevo-apellido-ayuda')}
            />
          </CampoClienteNuevo>
          <CampoClienteNuevo
            id="nuevo-telefono"
            etiqueta="Celular (WhatsApp)"
            error={error('telefono')}
            ayuda={ayudaDelCelular(datos.pais)}
          >
            <div className="flex gap-2">
              <SelectorPais
                valor={datos.pais}
                value={datos.pais}
                onChange={(e) => cambiar('pais', e.target.value as CodigoPais)}
              />
              <Input
                id="nuevo-telefono"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                placeholder={ejemploDelCelular(datos.pais)}
                className="h-10"
                value={datos.telefono}
                onChange={(e) => cambiar('telefono', e.target.value)}
                {...ariaDeCampo('nuevo-telefono', error('telefono'), 'nuevo-telefono-ayuda')}
              />
            </div>
          </CampoClienteNuevo>
          <CampoClienteNuevo id="nuevo-correo" etiqueta="Correo" error={error('correo')}>
            <Input
              id="nuevo-correo"
              type="email"
              autoComplete="off"
              maxLength={254}
              value={datos.correo}
              onChange={(e) => cambiar('correo', e.target.value)}
              {...ariaDeCampo('nuevo-correo', error('correo'))}
            />
          </CampoClienteNuevo>
        </div>
        <p className="text-xs text-muted-foreground">
          Se crea junto con la consulta, sin cuenta. Si después se registra en la web con este
          correo, su cuenta queda vinculada a esta ficha.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Label htmlFor="buscar-cliente">Buscá al cliente</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id="buscar-cliente"
          className="h-11 pl-9"
          autoComplete="off"
          placeholder="Nombre, apellido, correo, teléfono o etiqueta"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          {...ariaDeCampo('buscar-cliente', errores['cliente'])}
        />
      </div>
      {errores['cliente'] && (
        <p id={idDeError('buscar-cliente')} role="alert" className="text-xs text-destructive">
          {errores['cliente']}
        </p>
      )}

      {busqueda && clientes.isFetching && resultados.length === 0 && (
        <p className="text-sm text-muted-foreground">Buscando…</p>
      )}
      {busqueda && !clientes.isFetching && resultados.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No hay ningún cliente que coincida con «{busqueda}».
        </p>
      )}
      {resultados.length > 0 && (
        <ul className="divide-y divide-border overflow-hidden rounded-xl ring-1 ring-border">
          {resultados.map((cliente) => (
            <li key={cliente.id}>
              <button
                type="button"
                onClick={() => onCambiar({ tipo: 'existente', cliente })}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted"
              >
                <UserRound className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {nombreCompleto(cliente)} <EtiquetaCliente etiqueta={cliente.etiqueta} />
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {cliente.correo} · {cliente.telefono}
                  </span>
                </span>
                <span className="shrink-0 text-xs font-medium text-bordo">Elegir</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Button
        variant="outline"
        onClick={() => onCambiar({ tipo: 'nuevo', datos: datosDesdeLaBusqueda(texto) })}
      >
        <UserPlus /> Es un cliente nuevo
      </Button>
    </div>
  );
}
