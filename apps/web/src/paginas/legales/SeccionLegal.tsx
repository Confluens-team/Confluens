import type { ReactNode } from 'react';

// Un apartado de los textos legales (términos y condiciones, política de privacidad).
export function SeccionLegal({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="font-serif text-lg font-semibold text-bordo">{titulo}</h3>
      {children}
    </section>
  );
}
