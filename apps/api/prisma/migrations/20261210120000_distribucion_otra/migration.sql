-- «Otro» en la distribución (Franco, 10/12/2026): el armado de un salón en un día puede ser uno que
-- no está entre las distribuciones del salón, escrito a mano. O una distribución del salón o un texto,
-- nunca las dos.
ALTER TABLE "EventoSalon" ADD COLUMN "distribucionOtra" VARCHAR(40);

ALTER TABLE "EventoSalon" ADD CONSTRAINT "evento_salon_una_distribucion"
  CHECK ("distribucionId" IS NULL OR "distribucionOtra" IS NULL);
