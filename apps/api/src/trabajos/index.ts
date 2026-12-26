import cron from 'node-cron';

import { aplicarIncrementoMensual } from './incremento-mensual.trabajo.js';
import { controlarVigencia } from './vigencia.trabajo.js';

function ejecutarControlDeVigencia(): void {
  controlarVigencia().catch((error: unknown) => {
    console.error('Error en el control de vigencia de presupuestos:', error);
  });
}

function ejecutarIncrementoMensual(): void {
  aplicarIncrementoMensual()
    .then((fechas) => {
      if (fechas.length > 0) console.log(`Incremento mensual aplicado: ${fechas.join(', ')}`);
    })
    .catch((error: unknown) => {
      console.error('Error al aplicar el incremento mensual:', error);
    });
}

// RN-08: la vigencia se mide en días, alcanza con revisarla cada hora. También corre al levantar la
// API, para no esperar a la próxima hora si estuvo apagada (por ejemplo, dormida en el hosting).
// RN-10 (S-10): el incremento mensual se revisa igual, cada hora y al levantar: si el de hoy ya está
// aplicado no hace nada, y si la API estuvo dormida ese día lo aplica apenas despierta.
export function iniciarTrabajosProgramados(): void {
  ejecutarIncrementoMensual();
  ejecutarControlDeVigencia();
  cron.schedule('0 * * * *', () => {
    ejecutarIncrementoMensual();
    ejecutarControlDeVigencia();
  });
}
