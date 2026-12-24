-- Additive quotation generator fields. Existing quotations and order links are retained.
ALTER TYPE "QuotationStatus" ADD VALUE 'VIEWED';

ALTER TABLE "quotations"
  ADD COLUMN "customer_name" TEXT,
  ADD COLUMN "company_name" TEXT,
  ADD COLUMN "customer_phone" TEXT,
  ADD COLUMN "customer_email" TEXT,
  ADD COLUMN "billing_address" TEXT,
  ADD COLUMN "installation_location" TEXT,
  ADD COLUMN "screen_type" TEXT,
  ADD COLUMN "environment" "InstallationEnvironment",
  ADD COLUMN "pixel_pitch" TEXT,
  ADD COLUMN "screen_width" DECIMAL(10,2),
  ADD COLUMN "screen_height" DECIMAL(10,2),
  ADD COLUMN "screen_area" DECIMAL(12,3),
  ADD COLUMN "cabinet_quantity" INTEGER,
  ADD COLUMN "cabinet_dimensions" TEXT,
  ADD COLUMN "refresh_rate" TEXT,
  ADD COLUMN "controller_details" TEXT,
  ADD COLUMN "project_description" TEXT,
  ADD COLUMN "product_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "controller_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "installation_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "transportation_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "additional_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "taxable_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "viewed_at" TIMESTAMPTZ(3),
  ADD COLUMN "rejected_at" TIMESTAMPTZ(3);

CREATE TABLE "quotation_revisions" (
  "id" UUID NOT NULL,
  "quotation_id" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "snapshot" JSONB NOT NULL,
  "changed_by_id" UUID,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quotation_revisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "quotation_revisions_quotation_id_revision_key" ON "quotation_revisions"("quotation_id", "revision");
CREATE INDEX "quotation_revisions_quotation_id_created_at_idx" ON "quotation_revisions"("quotation_id", "created_at");
ALTER TABLE "quotation_revisions"
  ADD CONSTRAINT "quotation_revisions_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "quotation_revisions_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "quotation_number_sequence" (
  "key" TEXT NOT NULL,
  "value" BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT "quotation_number_sequence_pkey" PRIMARY KEY ("key")
);

-- Continue after existing numeric QUO-YYYY-NNNN quotation numbers.
INSERT INTO "quotation_number_sequence" ("key", "value")
SELECT 'quotation', COALESCE(MAX(NULLIF(regexp_replace("quotation_number", '^QUO-[0-9]{4}-', ''), "quotation_number")::BIGINT), 0)
FROM "quotations"
WHERE "quotation_number" ~ '^QUO-[0-9]{4}-[0-9]+$';
