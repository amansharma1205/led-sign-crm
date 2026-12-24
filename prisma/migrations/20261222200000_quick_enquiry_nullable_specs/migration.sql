-- Preserve existing lead requirements while allowing AI Quick Enquiry to represent unknowns as NULL.
ALTER TABLE "lead_requirements"
  ALTER COLUMN "board_type" DROP NOT NULL,
  ALTER COLUMN "quantity" DROP NOT NULL,
  ALTER COLUMN "quantity" DROP DEFAULT;

ALTER TABLE "quotations"
  ADD COLUMN "screen_dimension_unit" "DimensionUnit";
