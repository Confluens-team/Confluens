-- Formatos de armado de la landing, con la foto que reemplaza a los números romanos. Los cinco se
-- cargan acá (no en el seed) para que la base de la nube los tenga con solo migrar.
CREATE TABLE "FormatoArmado" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "fotoUrl" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FormatoArmado_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FormatoArmado_nombre_key" ON "FormatoArmado"("nombre");

INSERT INTO "FormatoArmado" ("nombre", "orden", "actualizadoEn") VALUES
    ('Auditorio', 1, CURRENT_TIMESTAMP),
    ('Escuela', 2, CURRENT_TIMESTAMP),
    ('Imperial', 3, CURRENT_TIMESTAMP),
    ('Montaje en U', 4, CURRENT_TIMESTAMP),
    ('Banquete', 5, CURRENT_TIMESTAMP);
