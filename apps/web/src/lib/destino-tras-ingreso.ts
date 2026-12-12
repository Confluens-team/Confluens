// A dónde iba el cliente cuando abrió el acceso (por ejemplo «Cotizá» desde un salón:
// /cotizar?salon=2). Si al ingresar todavía tiene que verificar el celular (ADR 0015), la sesión
// nueva lo manda a /verificar-celular antes de que el modal llegue a llevarlo al cotizador, y sin
// esto, al verificar volvía a la landing.
//
// Se guarda en sessionStorage para que sobreviva a una recarga en la pantalla del código. Es solo
// una comodidad de esta pestaña: si el navegador no deja usarlo, queda en memoria.
const CLAVE = 'confluens.destino-tras-ingreso';
let enMemoria: string | null = null;

export function recordarDestino(ruta: string): void {
  enMemoria = ruta;
  try {
    sessionStorage.setItem(CLAVE, ruta);
  } catch {
    // Sin sessionStorage (navegación privada estricta): alcanza con la copia en memoria.
  }
}

export function leerDestino(): string | null {
  try {
    return sessionStorage.getItem(CLAVE) ?? enMemoria;
  } catch {
    return enMemoria;
  }
}

export function olvidarDestino(): void {
  enMemoria = null;
  try {
    sessionStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}
