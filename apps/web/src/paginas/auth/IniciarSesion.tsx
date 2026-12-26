import { esquemaCredenciales, type Credenciales } from '@confluens/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';

import { LogoConfluens } from '@/components/LogoConfluens';
import { Button } from '@/components/ui/button';
import { InputContrasena } from '@/components/InputContrasena';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ariaDeCampo, idDeError } from '@/lib/campo-accesible';
import { ErrorApiCliente } from '@/lib/api';
import { useIniciarSesion } from '@/hooks/use-sesion';

// No hay un componente <Form> genérico de shadcn en este proyecto: el registry de
// shadcn con el estilo configurado ("radix-nova") no trae ese item para agregar
// (se comprobó con `npx shadcn view form`: no devuelve archivos). En vez de escribir
// una abstracción propia para un único formulario, se usa react-hook-form
// directamente sobre Input/Label — más simple y sin la complejidad de mantener un
// wrapper para un solo caso de uso (ver CLAUDE.md: no crear abstracciones para
// operaciones puntuales).
export function IniciarSesion() {
  const navigate = useNavigate();
  const iniciarSesion = useIniciarSesion();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Credenciales>({ resolver: zodResolver(esquemaCredenciales) });

  const onSubmit = handleSubmit((credenciales) => {
    iniciarSesion.mutate(credenciales);
  });

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-8 text-foreground sm:px-6">
      {/* Misma composición que el acceso del cliente (AccesoCliente.tsx), más grande, con el
          logo de Los Abuelos en lugar de la foto y la marca de Confluens sobre el formulario. */}
      <div className="grid w-full max-w-md overflow-hidden rounded-2xl bg-papel shadow-2xl ring-1 ring-border md:max-w-5xl md:grid-cols-[1fr_1.15fr]">
        <div className="hidden flex-col items-center justify-center gap-10 bg-gradient-to-b from-bordo to-bordo-oscuro p-8 text-center text-crema md:flex lg:p-10">
          <img
            src="/los-abuelos-logo.png"
            alt="Los Abuelos Servicios Gastronómicos"
            width={300}
            height={300}
            className="size-56 rounded-2xl shadow-2xl ring-1 ring-dorado/60 lg:size-72"
          />
          {/* font-display y no font-serif: Cinzel, la de los títulos, no tiene minúsculas. */}
          <p className="font-display text-4xl leading-tight font-medium text-balance text-white lg:text-[2.75rem]">
            Que te sea leve{' '}
            <span aria-hidden className="font-sans text-[0.85em]">
              🤗
            </span>
          </p>
        </div>

        <div className="p-6 sm:p-10 lg:px-14 lg:py-16">
          <LogoConfluens />
          <h1 className="mt-8 text-2xl font-semibold text-bordo sm:text-3xl">Ingresá al panel</h1>
          <p className="mt-2 text-sm text-muted-foreground sm:text-base">
            Con tu email y tu contraseña.
          </p>

          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                className="h-12 px-3.5 md:text-base"
                {...ariaDeCampo('email', errors.email?.message)}
                {...register('email')}
              />
              {/* AC4 de la auditoría de accesibilidad: el error queda asociado al input y se anuncia. */}
              {errors.email && (
                <p id={idDeError('email')} role="alert" className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="contrasena">Contraseña</Label>
              <InputContrasena
                id="contrasena"
                autoComplete="current-password"
                className="h-12 pl-3.5 md:text-base"
                {...ariaDeCampo('contrasena', errors.contrasena?.message)}
                {...register('contrasena')}
              />
              {errors.contrasena && (
                <p id={idDeError('contrasena')} role="alert" className="text-sm text-destructive">
                  {errors.contrasena.message}
                </p>
              )}
            </div>

            {iniciarSesion.isError && (
              // Mensaje genérico, igual que el backend (criterio 2 de HU-27): nunca se
              // muestra si falló el email o la contraseña, aunque la API sí devuelva
              // un mensaje propio — se prioriza que la UI no invente su propio texto
              // que termine filtrando información distinta a la del backend.
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {iniciarSesion.error instanceof ErrorApiCliente
                  ? iniciarSesion.error.message
                  : 'No se pudo iniciar sesión'}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              className="mt-1 h-12 text-base"
              disabled={iniciarSesion.isPending}
            >
              {iniciarSesion.isPending ? 'Ingresando…' : 'Ingresar'}
            </Button>
            <button
              type="button"
              onClick={() => navigate('/olvide-contrasena')}
              className="self-center text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
