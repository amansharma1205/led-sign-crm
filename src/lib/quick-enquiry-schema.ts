import { z } from "zod";

const boardTypeSchema = z.enum(["GLOW_SIGN_BOARD", "LED_LETTER", "ACRYLIC_SIGN_BOARD", "NEON_SIGN", "DIGITAL_DISPLAY", "ACP_SIGN_BOARD", "OTHER"]);
const dimensionUnitSchema = z.enum(["MM", "CM", "METER", "INCH", "FOOT"]);
const nullableText = (max: number) => z.string().max(max).nullable();

export const quickExtractionSchema = z.object({
  boardType: boardTypeSchema.nullable(),
  productType: nullableText(180),
  environment: z.enum(["INDOOR", "OUTDOOR"]).nullable(),
  pixelPitch: nullableText(80),
  mountingTypes: z.array(z.enum(["WALL_MOUNTED", "POLE_MOUNTED", "OTHER"])).max(3),
  width: z.number().finite().positive().max(100000).nullable(),
  height: z.number().finite().positive().max(100000).nullable(),
  dimensionUnit: dimensionUnitSchema.nullable(),
  quantity: z.number().int().positive().max(100000).nullable(),
  cabinetDimensions: nullableText(120),
  installationLocation: nullableText(500),
  materialSpecifications: nullableText(2000),
  lightingSpecifications: nullableText(2000),
  additionalRequirements: nullableText(4000),
  materialCost: z.number().finite().min(0).max(99999999999).nullable(),
  installationCost: z.number().finite().min(0).max(99999999999).nullable(),
  transportationCost: z.number().finite().min(0).max(99999999999).nullable(),
  controllerCost: z.number().finite().min(0).max(99999999999).nullable(),
  additionalCost: z.number().finite().min(0).max(99999999999).nullable(),
  discount: z.number().finite().min(0).max(99999999999).nullable(),
  gstRate: z.number().finite().min(0).max(100).nullable(),
  ambiguityWarnings: z.array(z.string().max(300)).max(12),
});

export type QuickExtraction = z.infer<typeof quickExtractionSchema>;

export function calculateQuickEnquiryArea(width: number | null, height: number | null) {
  return width !== null && height !== null ? Math.round(width * height * 1000) / 1000 : null;
}

export function calculateQuickEnquiryDraft(prices: Pick<QuickExtraction, "materialCost" | "installationCost" | "transportationCost" | "controllerCost" | "additionalCost" | "discount" | "gstRate">) {
  const values = [prices.materialCost, prices.controllerCost, prices.installationCost, prices.transportationCost, prices.additionalCost];
  const subtotal = roundMoney(values.reduce<number>((sum, value) => sum + (value ?? 0), 0));
  const discount = prices.discount ?? 0;
  const taxableAmount = roundMoney(Math.max(0, subtotal - Math.min(discount, subtotal)));
  const taxAmount = prices.gstRate === null ? null : roundMoney(taxableAmount * prices.gstRate / 100);
  const complete = values.every((value) => value !== null) && prices.discount !== null && prices.gstRate !== null;
  const totalAmount = complete && taxAmount !== null && discount <= subtotal ? roundMoney(taxableAmount + taxAmount) : null;
  return { subtotal, discountAmount: discount, taxableAmount, taxRate: prices.gstRate, taxAmount, totalAmount, discountExceedsSubtotal: discount > subtotal };
}

export type QuoteDecision = { value: number | null; notApplicable: boolean };
export type QuickQuotePrices = {
  materialCost: number | null;
  installation: QuoteDecision;
  transportation: QuoteDecision;
  controller: QuoteDecision;
  additional: QuoteDecision;
  discount: QuoteDecision;
  gstRate: number | null;
};

export function calculateQuickEnquiryQuotation(prices: QuickQuotePrices) {
  if (prices.materialCost === null) throw new Error("Enter a product or material price before creating a quotation.");
  if (prices.gstRate === null) throw new Error("Enter the GST rate or save this as an enquiry only.");
  const resolve = (label: string, decision: QuoteDecision) => {
    if (decision.value !== null && decision.notApplicable) throw new Error(`${label} cannot have a value and be marked not applicable.`);
    if (decision.value === null && !decision.notApplicable) throw new Error(`Enter ${label.toLowerCase()} or confirm it is not applicable.`);
    return decision.value ?? 0;
  };
  const installationAmount = resolve("Installation charges", prices.installation);
  const transportationAmount = resolve("Transportation charges", prices.transportation);
  const controllerAmount = resolve("Controller price", prices.controller);
  const additionalAmount = resolve("Additional charges", prices.additional);
  const discountAmount = resolve("Discount", prices.discount);
  const subtotal = roundMoney(prices.materialCost + installationAmount + transportationAmount + controllerAmount + additionalAmount);
  if (discountAmount > subtotal) throw new Error("Discount cannot exceed the subtotal.");
  const taxableAmount = roundMoney(subtotal - discountAmount);
  const taxAmount = roundMoney(taxableAmount * prices.gstRate / 100);
  return { productAmount: roundMoney(prices.materialCost), controllerAmount, installationAmount, transportationAmount, additionalAmount, discountAmount, subtotal, taxableAmount, taxRate: prices.gstRate, taxAmount, totalAmount: roundMoney(taxableAmount + taxAmount) };
}

function roundMoney(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100; }
