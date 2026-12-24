-- AlterTable
ALTER TABLE "Pago" ADD COLUMN     "excedente" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- HU-52: lo apartado de un pago no puede superar lo que se pagó.
ALTER TABLE "Pago" ADD CONSTRAINT "pago_excedente_dentro_del_monto" CHECK ("excedente" >= 0 AND "excedente" <= "monto");
