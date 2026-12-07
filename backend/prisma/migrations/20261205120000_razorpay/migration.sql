-- Razorpay checkout: pending orders, and the gateway payment id on paid rows.
ALTER TABLE "Payment" ADD COLUMN "gatewayRef" TEXT;

CREATE TYPE "PaymentOrderStatus" AS ENUM ('CREATED', 'PAID');

CREATE TABLE "PaymentOrder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "gatewayOrderId" TEXT NOT NULL,
    "gatewayPaymentId" TEXT,
    "status" "PaymentOrderStatus" NOT NULL DEFAULT 'CREATED',
    "amount" INTEGER NOT NULL,
    "discountPct" INTEGER NOT NULL DEFAULT 0,
    "pointsUsed" INTEGER NOT NULL DEFAULT 0,
    "lines" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "PaymentOrder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentOrder_gatewayOrderId_key" ON "PaymentOrder"("gatewayOrderId");
CREATE INDEX "PaymentOrder_userId_idx" ON "PaymentOrder"("userId");
