-- Verificación del celular del cliente con Bird Verify (ADR 0015). Null: sin verificar. Los
-- clientes que ya existen quedan sin verificar y lo hacen en su próximo inicio de sesión.
-- AlterTable
ALTER TABLE "Cliente" ADD COLUMN     "celularVerificadoEn" TIMESTAMP(3);
