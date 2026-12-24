import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional().transform((value) => value || null);
const numberField = (label: string, max = 99_999_999_999) => z.preprocess((value) => value === "" || value === undefined ? undefined : value, z.coerce.number({ error: `${label} is required and must be a number.` }).finite().min(0, `${label} cannot be negative.`).max(max, `${label} is too large.`));
const optionalPositive = z.union([z.literal(""), z.coerce.number().finite().positive()]).optional().transform((value) => value === "" || value === undefined ? null : value);

export const quotationInputSchema = z.object({
  leadId: z.string().uuid(),
  customerName: z.string().trim().min(1, "Customer name is required.").max(160),
  companyName: optionalText(200), customerPhone: optionalText(40), customerEmail: z.union([z.literal(""), z.email().max(254)]).optional().transform((v) => v || null),
  billingAddress: optionalText(2000), installationLocation: optionalText(2000),
  screenType: optionalText(160), environment: z.union([z.literal(""), z.enum(["INDOOR", "OUTDOOR"])]).optional().transform((v) => v || null),
  pixelPitch: optionalText(80), screenWidth: optionalPositive, screenHeight: optionalPositive,
  screenDimensionUnit: z.enum(["MM", "CM", "METER", "INCH", "FOOT"]).optional().default("METER"),
  cabinetQuantity: z.union([z.literal(""), z.coerce.number().int().min(1).max(100000)]).optional().transform((v) => v === "" || v === undefined ? null : v),
  cabinetDimensions: optionalText(120), refreshRate: optionalText(120), controllerDetails: optionalText(1000), projectDescription: optionalText(5000),
  paymentTerms: optionalText(2000), warranty: optionalText(2000),
  productUnitPrice: numberField("Cabinet price"), controllerAmount: numberField("Controller price"), installationAmount: numberField("Installation charges"),
  transportationAmount: numberField("Transportation"), additionalAmount: numberField("Additional charges"), discountAmount: numberField("Discount"), taxRate: numberField("GST percentage", 100),
  validUntil: z.union([z.literal(""), z.iso.date()]).optional().transform((v) => v || null), customerNotes: optionalText(5000),
});

export type QuotationInput = z.infer<typeof quotationInputSchema>;

export function getQuotationFormValues(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

export function calculateQuotation(input: QuotationInput) {
  const quantity = input.cabinetQuantity ?? 1;
  const productAmount = roundMoney(input.productUnitPrice * quantity);
  const amounts = [productAmount, input.controllerAmount, input.installationAmount, input.transportationAmount, input.additionalAmount];
  const subtotal = roundMoney(amounts.reduce((sum, value) => sum + value, 0));
  if (input.discountAmount > subtotal) throw new Error("Discount cannot exceed the subtotal.");
  const taxableAmount = roundMoney(subtotal - input.discountAmount);
  const taxAmount = roundMoney(taxableAmount * input.taxRate / 100);
  return { productAmount, subtotal, taxableAmount, taxAmount, totalAmount: roundMoney(taxableAmount + taxAmount) };
}

function roundMoney(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100; }
