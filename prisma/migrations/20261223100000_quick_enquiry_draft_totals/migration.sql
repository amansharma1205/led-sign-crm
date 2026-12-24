-- Keep missing GST and final totals explicitly pending for AI-created draft quotations.
ALTER TABLE "quotations"
  ALTER COLUMN "tax_rate" DROP NOT NULL,
  ALTER COLUMN "tax_rate" DROP DEFAULT,
  ALTER COLUMN "tax_amount" DROP NOT NULL,
  ALTER COLUMN "tax_amount" DROP DEFAULT,
  ALTER COLUMN "total_amount" DROP NOT NULL,
  ALTER COLUMN "total_amount" DROP DEFAULT,
  ADD COLUMN "pending_fields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
