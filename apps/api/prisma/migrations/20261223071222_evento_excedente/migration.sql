-- AlterTable
ALTER TABLE "Evento" ADD COLUMN     "excedente" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- HU-52: el excedente apartado nunca es negativo.
ALTER TABLE "Evento" ADD CONSTRAINT "evento_excedente_no_negativo" CHECK ("excedente" >= 0);
