-- HU-34 / RN-10: el porcentaje general de incremento en tramos consecutivos y el porcentaje propio
-- de cada servicio, que reemplaza al general.

-- AlterTable
ALTER TABLE "Servicio" ADD COLUMN     "porcentajeIncremento" DECIMAL(5,2);
ALTER TABLE "Servicio" ADD CONSTRAINT "servicio_porcentaje_incremento_valido"
  CHECK ("porcentajeIncremento" IS NULL OR ("porcentajeIncremento" >= 0 AND "porcentajeIncremento" <= 100));

-- CreateTable
CREATE TABLE "TramoIncremento" (
    "id" SERIAL NOT NULL,
    "desde" DATE NOT NULL,
    "hasta" DATE,
    "porcentaje" DECIMAL(5,2) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TramoIncremento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "tramo_fin_no_anterior_al_inicio" CHECK ("hasta" IS NULL OR "hasta" >= "desde"),
    CONSTRAINT "tramo_porcentaje_valido" CHECK ("porcentaje" >= 0 AND "porcentaje" <= 100),
    -- Dos tramos nunca se pisan. Que además sean consecutivos (sin huecos) lo controla la API, que
    -- reemplaza la lista entera en una transacción.
    CONSTRAINT "tramo_sin_solapamiento"
      EXCLUDE USING gist (daterange("desde", "hasta", '[]') WITH &&)
);

-- El primer tramo: el porcentaje mensual que había hasta ahora, desde hoy (en la zona de los
-- eventos, ADR 0010) y sin fin. Sin la fila de ConfiguracionPrecios (una base armada a mano), 0%.
INSERT INTO "TramoIncremento" ("desde", "hasta", "porcentaje")
SELECT (now() AT TIME ZONE 'America/Argentina/Cordoba')::date,
       NULL,
       COALESCE((SELECT "porcentajeMensual" FROM "ConfiguracionPrecios" WHERE "id" = 1), 0);
