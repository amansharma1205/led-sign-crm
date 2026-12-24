import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { quickExtractionSchema, type QuickExtraction } from "@/lib/quick-enquiry-schema";

type ReceiptPayload = { textHash: string; extractedAt: string; extraction: QuickExtraction };

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
  return value;
}

export function createQuickEnquiryReceipt(originalText: string, extraction: QuickExtraction, extractedAt: string) {
  const payload: ReceiptPayload = { textHash: createHash("sha256").update(originalText).digest("hex"), extractedAt, extraction };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyQuickEnquiryReceipt(receipt: string, originalText: string): ReceiptPayload | null {
  const [encoded, signature, extra] = receipt.split(".");
  if (!encoded || !signature || extra) return null;
  const expected = Buffer.from(createHmac("sha256", secret()).update(encoded).digest("base64url"));
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as ReceiptPayload;
    if (payload.textHash !== createHash("sha256").update(originalText).digest("hex")) return null;
    if (!Number.isFinite(new Date(payload.extractedAt).getTime())) return null;
    const parsed = quickExtractionSchema.safeParse(payload.extraction);
    return parsed.success ? { ...payload, extraction: parsed.data } : null;
  } catch { return null; }
}
