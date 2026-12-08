import { borrarFotoReemplazada } from '../../lib/cloudinary.js';
import { ErrorApi } from '../../lib/errores.js';
import * as repositorioReal from './formatos-armado.repositorio.js';
import type { FormatosArmadoRepositorio } from './formatos-armado.repositorio.js';

export async function listarFormatosArmado(repo: FormatosArmadoRepositorio = repositorioReal) {
  return repo.listar();
}

// Asigna (o quita, con null) la foto del formato. Mismo criterio que la foto de un servicio: 404
// antes de escribir y la foto anterior se borra de Cloudinary después de guardar (ADR 0009).
export async function actualizarFotoFormato(
  id: number,
  fotoUrl: string | null,
  usuarioId: number,
  repo: FormatosArmadoRepositorio = repositorioReal,
  fotos = { borrarFotoReemplazada },
) {
  const formato = await repo.buscarPorId(id);
  if (!formato) throw ErrorApi.noEncontrado('No existe el formato de armado indicado');

  const fotoAnterior = formato.fotoUrl;
  const actualizado = await repo.actualizarFoto(id, fotoUrl, fotoAnterior, usuarioId);
  await fotos.borrarFotoReemplazada(fotoAnterior, fotoUrl);
  return actualizado;
}
