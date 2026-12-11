// El armado de un salón en un día como lo devuelve la API (esquemaArmado de shared): la distribución
// del salón o «Otro» (Franco, 10/12/2026), con id null y el texto escrito a mano como nombre. Null
// mientras no tiene ninguno.
export function armadoDe(fila: {
  distribucion: { id: number; nombre: string } | null;
  distribucionOtra: string | null;
}): { id: number | null; nombre: string } | null {
  if (fila.distribucion) return { id: fila.distribucion.id, nombre: fila.distribucion.nombre };
  return fila.distribucionOtra ? { id: null, nombre: fila.distribucionOtra } : null;
}
