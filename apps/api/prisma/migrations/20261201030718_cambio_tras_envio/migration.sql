-- Franco, 01/12/2026: marca de un recálculo automático que cambió el total después de mandar el PDF.

-- AlterTable
ALTER TABLE "Presupuesto" ADD COLUMN     "cambioTrasEnvioEn" TIMESTAMP(3);
