-- HU-51: la observación de cada servicio propio del evento (los adicionales escritos a mano).
-- Opcional: las líneas que ya existen quedan sin observación.
-- AlterTable
ALTER TABLE "LineaPresupuesto" ADD COLUMN     "observacion" VARCHAR(300);
