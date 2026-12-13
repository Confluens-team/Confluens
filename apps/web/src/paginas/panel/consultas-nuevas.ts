import type { PresupuestoListado } from '@confluens/shared';

// Una consulta es «Nueva» mientras nadie le avisó al cliente que llegó (mismo criterio que la
// etiqueta «Nuevo» del listado de consultas).
export function esConsultaNueva(
  consulta: Pick<PresupuestoListado, 'avisoRecepcionEn' | 'estado'>,
): boolean {
  return consulta.avisoRecepcionEn === null && consulta.estado !== 'Cancelado';
}

/**
 * De qué consultas nuevas hay que avisar, comparando con las que ya se avisaron en este navegador.
 * `avisadas` en null es la primera vez: se toman las nuevas que ya había como avisadas, para no
 * llenar la pantalla de avisos de consultas viejas al abrir el panel. Devuelve también la lista para
 * guardar, que son solo las que siguen nuevas: así no crece sin fin.
 */
export function consultasParaAvisar<
  T extends Pick<PresupuestoListado, 'id' | 'avisoRecepcionEn' | 'estado'>,
>(listado: T[], avisadas: number[] | null): { aAvisar: T[]; avisadas: number[] } {
  const nuevas = listado.filter(esConsultaNueva);
  const ids = nuevas.map((consulta) => consulta.id);
  if (avisadas === null) return { aAvisar: [], avisadas: ids };
  const yaAvisadas = new Set(avisadas);
  return { aAvisar: nuevas.filter((consulta) => !yaAvisadas.has(consulta.id)), avisadas: ids };
}
