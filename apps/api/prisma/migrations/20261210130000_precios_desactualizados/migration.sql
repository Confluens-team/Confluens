-- Franco, 10/12/2026: un cambio del catálogo ya no recalcula solo los presupuestos en consulta. Los
-- marca con los precios anteriores y el Responsable de Eventos decide si los recalcula o los mantiene.
-- recalculoDescartado guarda la firma (sha-256 en hexadecimal) del recálculo que decidió no aplicar.
ALTER TABLE "Presupuesto" ADD COLUMN "preciosDesactualizadosEn" TIMESTAMP(3);
ALTER TABLE "Presupuesto" ADD COLUMN "recalculoDescartado" VARCHAR(64);
