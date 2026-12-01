import { type CodigoPais, normalizarCelular, PAISES_TELEFONICOS } from '@confluens/shared';

export interface OpcionPais {
  pais: CodigoPais;
  nombre: string;
  prefijo: string;
  bandera: string;
}

// Bandera como emoji: cada letra del código ISO pasa a su "regional indicator symbol".
function bandera(pais: string): string {
  return String.fromCodePoint(...[...pais].map((letra) => 0x1f1e6 + letra.charCodeAt(0) - 65));
}

// Nombres en español desde el navegador, para no mantener una lista propia de países.
const nombres = new Intl.DisplayNames(['es'], { type: 'region' });

// Opciones del selector de país del celular, ordenadas por nombre.
export const OPCIONES_PAIS: OpcionPais[] = PAISES_TELEFONICOS.map(({ pais, prefijo }) => ({
  pais,
  prefijo,
  nombre: nombres.of(pais) ?? pais,
  bandera: bandera(pais),
})).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

// El cliente elige el país en el selector y escribe solo el número nacional (3516167991): el código
// del país lo agrega el sistema. A la API viaja el celular ya en formato internacional.
export function telefonoInternacional(numero: string, pais: CodigoPais): string {
  const prefijo = OPCIONES_PAIS.find((opcion) => opcion.pais === pais)?.prefijo ?? '';
  // Si no es un celular válido en ese país, se valida igual con el código adelante: así el error
  // es el del país elegido y no se acepta por casualidad como número argentino.
  return normalizarCelular(numero, pais) ?? (numero.trim() && `+${prefijo} ${numero.trim()}`);
}

// Ayuda que va debajo del campo del celular, según el país elegido. La comparten el registro, la
// ficha del cliente y el alta en la consulta manual (A2 del Sprint 6).
export function ayudaDelCelular(pais: CodigoPais): string {
  return pais === 'AR'
    ? 'Código de área y número, sin 0 ni 15.'
    : 'Número de celular sin el código del país.';
}

export function ejemploDelCelular(pais: CodigoPais): string {
  return pais === 'AR' ? '3516167991' : 'Número de celular';
}
