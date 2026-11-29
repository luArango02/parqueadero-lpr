-- CreateEnum
CREATE TYPE "ModoPago" AS ENUM ('SANDBOX', 'MOCK');

-- AlterTable
ALTER TABLE "transacciones_pago" ADD COLUMN     "modo" "ModoPago" NOT NULL DEFAULT 'SANDBOX';
