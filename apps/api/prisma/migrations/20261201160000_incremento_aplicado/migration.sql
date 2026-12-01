-- RN-10 (S-10): los meses cuyo incremento mensual ya se aplicó al tarifario, uno por fila (día 1).
CREATE TABLE "IncrementoAplicado" (
    "mes" DATE NOT NULL,
    "aplicadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IncrementoAplicado_pkey" PRIMARY KEY ("mes")
);
