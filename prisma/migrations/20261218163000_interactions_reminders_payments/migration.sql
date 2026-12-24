-- Additive interaction/reminder/order-payment data. Existing leads and histories are retained.
ALTER TYPE "ActivityType" ADD VALUE 'INCOMING_CALL';
ALTER TYPE "ActivityType" ADD VALUE 'OUTGOING_CALL';
ALTER TYPE "ActivityType" ADD VALUE 'WHATSAPP';
ALTER TYPE "ActivityType" ADD VALUE 'ORDER_CONFIRMED';
ALTER TYPE "ActivityType" ADD VALUE 'FOLLOW_UP_SCHEDULED';
ALTER TYPE "ActivityType" ADD VALUE 'FOLLOW_UP_COMPLETED';
ALTER TYPE "ActivityType" ADD VALUE 'FOLLOW_UP_CANCELLED';
ALTER TYPE "ActivityType" ADD VALUE 'FOLLOW_UP_RESCHEDULED';
ALTER TYPE "ActivityType" ADD VALUE 'PAYMENT_UPDATE';

CREATE TYPE "FollowUpStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');
CREATE TYPE "PaymentStatus" AS ENUM ('NOT_REQUESTED', 'ADVANCE_REQUESTED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'REFUNDED');
CREATE TYPE "PaymentEventType" AS ENUM ('ADVANCE_REQUESTED', 'PAYMENT_RECEIVED', 'REFUND_ISSUED');

ALTER TABLE "follow_ups"
    ADD COLUMN "status" "FollowUpStatus" NOT NULL DEFAULT 'PENDING',
    ADD COLUMN "cancelled_at" TIMESTAMPTZ(3),
    ADD COLUMN "rescheduled_from_id" UUID;

-- Preserve completed reminders already in the database when adding the explicit status.
UPDATE "follow_ups"
SET "status" = 'COMPLETED'
WHERE "completed_at" IS NOT NULL;

ALTER TABLE "sales_orders"
    ADD COLUMN "payment_status" "PaymentStatus" NOT NULL DEFAULT 'NOT_REQUESTED',
    ADD COLUMN "payment_due_at" TIMESTAMPTZ(3);

CREATE TABLE "payment_events" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "recorded_by_id" UUID,
    "type" "PaymentEventType" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "payment_method" TEXT,
    "transaction_reference" TEXT,
    "note" TEXT,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "follow_ups_status_due_at_idx" ON "follow_ups"("status", "due_at");
CREATE INDEX "follow_ups_rescheduled_from_id_idx" ON "follow_ups"("rescheduled_from_id");
CREATE INDEX "sales_orders_payment_status_payment_due_at_idx" ON "sales_orders"("payment_status", "payment_due_at");
CREATE INDEX "payment_events_order_id_occurred_at_idx" ON "payment_events"("order_id", "occurred_at");

ALTER TABLE "follow_ups"
    ADD CONSTRAINT "follow_ups_rescheduled_from_id_fkey"
    FOREIGN KEY ("rescheduled_from_id") REFERENCES "follow_ups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "payment_events"
    ADD CONSTRAINT "payment_events_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "sales_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "payment_events_recorded_by_id_fkey"
    FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
