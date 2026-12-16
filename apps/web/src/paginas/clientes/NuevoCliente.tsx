import {
  type AltaClientePorPersonal,
  type ClienteConResumen,
  type CodigoPais,
  esquemaAltaClientePorPersonal,
  PAIS_POR_DEFECTO,
} from '@confluens/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { type Resolver, useForm, useWatch } from 'react-hook-form';

import { SelectorPais } from '@/components/SelectorPais';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCrearCliente } from '@/hooks/use-clientes';
import { ErrorApiCliente } from '@/lib/api';
import { ariaDeCampo } from '@/lib/campo-accesible';
import { ayudaDelCelular, telefonoInternacional } from '@/lib/paises';

import { Campo } from './EditorDatosCliente';

// El celular se carga como en el registro (A2 del Sprint 6): el país en el selector y el número
// nacional en el campo. A la API viaja en formato internacional.
type Campos = {
  nombre: string;
  apellido: string;
  pais: CodigoPais;
  telefono: string;
  correo: string;
};

// Alta de un cliente desde la pestaña Clientes (dominio.md, «Alta de clientes por el personal»): el
// mismo formulario que el de la consulta manual, sin la consulta. El cliente nace sin cuenta y, si
// después se registra en la web con ese correo, su cuenta se vincula a esta ficha. La validación es
// la misma que hace la API.
export function NuevoCliente({
  onCreado,
  onCancelar,
}: {
  onCreado: (cliente: ClienteConResumen) => void;
  onCancelar: () => void;
}) {
  const crear = useCrearCliente();

  // El apellido pasa por un preprocess (vacío = ausente) y su tipo de entrada queda como unknown: el
  // formulario lo maneja como texto, así que se ajusta el tipo del resultado del resolver.
  type ResultadoResolver = ReturnType<Resolver<Campos, unknown, AltaClientePorPersonal>>;
  const resolver: Resolver<Campos, unknown, AltaClientePorPersonal> = (
    { pais, ...valores },
    contexto,
    opciones,
  ) =>
    zodResolver(esquemaAltaClientePorPersonal)(
      { ...valores, telefono: telefonoInternacional(valores.telefono, pais) },
      contexto,
      {
        ...opciones,
        names: opciones.names?.filter(
          (campo): campo is Exclude<keyof Campos, 'pais'> => campo !== 'pais',
        ),
      },
    ) as unknown as ResultadoResolver;

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<Campos, unknown, AltaClientePorPersonal>({
    resolver,
    defaultValues: {
      nombre: '',
      apellido: '',
      pais: PAIS_POR_DEFECTO,
      telefono: '',
      correo: '',
    },
  });
  const pais = useWatch({ control, name: 'pais' });

  const guardar = handleSubmit((datos) => crear.mutate(datos, { onSuccess: onCreado }));

  const errorDelServidor =
    crear.error instanceof ErrorApiCliente
      ? crear.error.message
      : crear.error
        ? 'No se pudo crear el cliente.'
        : null;

  return (
    <form
      noValidate
      onSubmit={(e) => void guardar(e)}
      aria-label="Nuevo cliente"
      className="grid gap-4 rounded-xl bg-card p-4 ring-1 ring-border sm:grid-cols-2"
    >
      <Campo id="nuevo-nombre" etiqueta="Nombre o razón social" error={errors.nombre?.message}>
        <Input
          id="nuevo-nombre"
          autoFocus
          autoComplete="off"
          maxLength={100}
          {...ariaDeCampo('nuevo-nombre', errors.nombre?.message)}
          {...register('nombre')}
        />
      </Campo>
      <Campo
        id="nuevo-apellido"
        etiqueta="Apellido (opcional)"
        error={errors.apellido?.message}
        ayuda="Dejalo vacío si es una razón social."
      >
        <Input
          id="nuevo-apellido"
          autoComplete="off"
          maxLength={100}
          {...ariaDeCampo('nuevo-apellido', errors.apellido?.message, 'nuevo-apellido-ayuda')}
          {...register('apellido')}
        />
      </Campo>
      <Campo
        id="nuevo-telefono"
        etiqueta="Celular (WhatsApp)"
        error={errors.telefono?.message}
        ayuda={ayudaDelCelular(pais)}
      >
        <div className="flex gap-2">
          <SelectorPais valor={pais} {...register('pais')} />
          <Input
            id="nuevo-telefono"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="Número de celular"
            className="h-10"
            {...ariaDeCampo('nuevo-telefono', errors.telefono?.message, 'nuevo-telefono-ayuda')}
            {...register('telefono')}
          />
        </div>
      </Campo>
      <Campo id="nuevo-correo" etiqueta="Correo" error={errors.correo?.message}>
        <Input
          id="nuevo-correo"
          type="email"
          autoComplete="off"
          maxLength={254}
          {...ariaDeCampo('nuevo-correo', errors.correo?.message)}
          {...register('correo')}
        />
      </Campo>

      <p className="text-xs text-muted-foreground sm:col-span-2">
        Se crea sin cuenta. Si después se registra en la web con este correo, su cuenta queda
        vinculada a esta ficha.
      </p>
      {errorDelServidor && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:col-span-2"
        >
          {errorDelServidor}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={crear.isPending}>
          {crear.isPending ? 'Creando…' : 'Crear cliente'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={crear.isPending}
          onClick={onCancelar}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
