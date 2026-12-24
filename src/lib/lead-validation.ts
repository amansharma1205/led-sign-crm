import { z } from "zod";

const emptyToUndefined = (value: unknown) => (value === "" || value === null ? undefined : value);
const optionalPositiveNumber = z.preprocess(emptyToUndefined, z.coerce.number().finite().positive().optional());
const optionalMoney = z.preprocess(emptyToUndefined, z.coerce.number().finite().min(0, "Estimated value cannot be negative.").optional());
const optionalQuantity = z.preprocess(emptyToUndefined, z.coerce.number().int().min(1, "Quantity must be at least 1.").max(100000).optional());

export const leadInputSchema = z
  .object({
    customerName: z.string().trim().min(2, "Enter the customer name.").max(160),
    companyName: z.string().trim().max(180).optional().default(""),
    phone: z.string().trim().max(40).optional().default(""),
    email: z
      .string()
      .trim()
      .max(254)
      .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address.")
      .optional()
      .default(""),
    sourceLabel: z.string().trim().min(1, "Choose a lead source.").max(100),
    boardType: z.preprocess(emptyToUndefined, z.enum(["GLOW_SIGN_BOARD", "LED_LETTER", "ACRYLIC_SIGN_BOARD", "NEON_SIGN", "DIGITAL_DISPLAY", "ACP_SIGN_BOARD", "OTHER"]).optional()),
    width: optionalPositiveNumber,
    height: optionalPositiveNumber,
    dimensionUnit: z.enum(["MM", "CM", "METER", "INCH", "FOOT"]),
    installationEnvironment: z.preprocess(emptyToUndefined, z.enum(["INDOOR", "OUTDOOR"]).optional()),
    materialRequirements: z.string().trim().max(2000).optional().default(""),
    lightingRequirements: z.string().trim().max(2000).optional().default(""),
    quantity: optionalQuantity,
    installationAddress: z.string().trim().max(500).optional().default(""),
    customerRequirements: z.string().trim().min(3, "Describe the customer requirements.").max(5000),
    estimatedValue: optionalMoney,
    followUpDate: z.string().trim().optional().default(""),
    statusCode: z.enum(["NEW", "CONTACTED", "REQUIREMENT_RECEIVED", "SITE_SURVEY", "QUOTATION_SENT", "NEGOTIATION", "WON", "LOST"]).optional(),
  })
  .refine((data) => data.phone.length >= 7 || data.email.length > 0, {
    path: ["phone"],
    message: "Enter a phone number or email address.",
  })
  .refine((data) => (data.width === undefined) === (data.height === undefined), {
    path: ["width"],
    message: "Enter both width and height, or leave both blank.",
  })
  .refine((data) => {
    if (!data.followUpDate) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.followUpDate)) return false;
    const date = new Date(`${data.followUpDate}T09:00:00+05:30`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(data.followUpDate);
  }, {
    path: ["followUpDate"],
    message: "Choose a valid follow-up date.",
  });

export type LeadInput = z.infer<typeof leadInputSchema>;
