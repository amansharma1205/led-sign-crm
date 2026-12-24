-- Unpredictable public links are opt-in for existing quotations and generated on new quotations.
ALTER TABLE "quotations"
  ADD COLUMN "public_access_token" VARCHAR(64),
  ADD COLUMN "public_access_revoked_at" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX "quotations_public_access_token_key" ON "quotations"("public_access_token");
