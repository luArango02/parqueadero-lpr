-- CreateEnum
CREATE TYPE "ProveedorPago" AS ENUM ('WOMPI');

-- CreateEnum
CREATE TYPE "EstadoTransaccionPago" AS ENUM ('INICIADA', 'PENDIENTE', 'APROBADA', 'RECHAZADA', 'ANULADA', 'ERROR', 'EXPIRADA');

-- CreateTable
CREATE TABLE "transacciones_pago" (
    "id" TEXT NOT NULL,
    "cobro_id" TEXT NOT NULL,
    "proveedor" "ProveedorPago" NOT NULL DEFAULT 'WOMPI',
    "referencia" TEXT NOT NULL,
    "transaccion_externa_id" TEXT,
    "medio" "MedioPago",
    "estado" "EstadoTransaccionPago" NOT NULL DEFAULT 'INICIADA',
    "valor_en_centavos" BIGINT NOT NULL,
    "moneda" TEXT NOT NULL DEFAULT 'COP',
    "iniciado_por_id" TEXT NOT NULL,
    "cobro_activo_id" TEXT,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL,
    "expira_en" TIMESTAMPTZ(3) NOT NULL,
    "finalizado_en" TIMESTAMPTZ(3),

    CONSTRAINT "transacciones_pago_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "transacciones_pago_referencia_key" ON "transacciones_pago"("referencia");

-- CreateIndex
CREATE UNIQUE INDEX "transacciones_pago_transaccion_externa_id_key" ON "transacciones_pago"("transaccion_externa_id");

-- CreateIndex
CREATE UNIQUE INDEX "transacciones_pago_cobro_activo_id_key" ON "transacciones_pago"("cobro_activo_id");

-- CreateIndex
CREATE INDEX "transacciones_pago_cobro_id_estado_idx" ON "transacciones_pago"("cobro_id", "estado");

-- AddForeignKey
ALTER TABLE "transacciones_pago" ADD CONSTRAINT "transacciones_pago_cobro_id_fkey" FOREIGN KEY ("cobro_id") REFERENCES "cobros"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transacciones_pago" ADD CONSTRAINT "transacciones_pago_iniciado_por_id_fkey" FOREIGN KEY ("iniciado_por_id") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
