import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";

export async function nextQuotationNumber(tx: Prisma.TransactionClient) {
  const [sequence] = await tx.$queryRaw<Array<{ value: bigint }>>`
    INSERT INTO "quotation_number_sequence" ("key", "value") VALUES ('quotation', 1)
    ON CONFLICT ("key") DO UPDATE SET "value" = "quotation_number_sequence"."value" + 1
    RETURNING "value"
  `;
  return `QUO-${new Date().getFullYear()}-${sequence.value.toString().padStart(5, "0")}`;
}

export function newPublicQuotationToken() {
  return randomBytes(32).toString("base64url");
}
