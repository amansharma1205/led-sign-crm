import { z } from "zod";
import { isValidCustomerPhone } from "@/lib/quick-enquiry-phone";
import { quickExtractionSchema } from "@/lib/quick-enquiry-schema";

const emptyToNull = (value: unknown) => value === "" || value === null || value === undefined ? null : value;
const optionalMoney = z.preprocess(emptyToNull, z.union([z.null(), z.coerce.number().finite().min(0, "Price cannot be negative.").max(99999999999)]));
const optionalPositive = z.preprocess(emptyToNull, z.union([z.null(), z.coerce.number().finite().positive().max(100000)]));
const optionalQuantity = z.preprocess(emptyToNull, z.union([z.null(), z.coerce.number().int().positive().max(100000)]));
const optionalText = (max: number) => z.string().trim().max(max).optional().default("");
const checkbox = z.preprocess((value) => value === "on" || value === "true", z.boolean());

export const quickEnquirySubmissionSchema = z.object({
  customerName: z.string().trim().min(2, "Enter the customer name.").max(160),
  mobile: z.string().trim().min(1, "Enter a mobile number.").max(40).refine(isValidCustomerPhone, "Enter a valid Indian mobile or international number with country code."),
  companyName: optionalText(180),
  email: z.string().trim().max(254).refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address.").optional().default(""),
  location: optionalText(500),
  originalDescription: z.string().trim().min(5, "Enter the customer requirement.").max(5000),
  receipt: z.string().min(20).max(12000),
  gstSource: z.enum(["ai", "configured", "employee", ""]).optional().default(""),
  selectedContactId: z.union([z.literal(""), z.uuid()]).optional().default(""),
  boardType: z.preprocess(emptyToNull, z.enum(["GLOW_SIGN_BOARD", "LED_LETTER", "ACRYLIC_SIGN_BOARD", "NEON_SIGN", "DIGITAL_DISPLAY", "ACP_SIGN_BOARD", "OTHER"]).nullable()),
  productType: optionalText(180),
  environment: z.preprocess(emptyToNull, z.enum(["INDOOR", "OUTDOOR"]).nullable()),
  pixelPitch: optionalText(80),
  width: optionalPositive,
  height: optionalPositive,
  dimensionUnit: z.preprocess(emptyToNull, z.enum(["MM", "CM", "METER", "INCH", "FOOT"]).nullable()),
  quantity: optionalQuantity,
  cabinetDimensions: optionalText(120),
  installationLocation: optionalText(500),
  materialSpecifications: optionalText(2000),
  lightingSpecifications: optionalText(2000),
  additionalRequirements: optionalText(4000),
  materialCost: optionalMoney,
  installationCost: optionalMoney,
  transportationCost: optionalMoney,
  controllerCost: optionalMoney,
  additionalCost: optionalMoney,
  discount: optionalMoney,
  gstRate: z.preprocess(emptyToNull, z.union([z.null(), z.coerce.number().finite().min(0).max(100)])),
  installationNotApplicable: checkbox,
  transportationNotApplicable: checkbox,
  controllerNotApplicable: checkbox,
  additionalNotApplicable: checkbox,
  discountNotApplicable: checkbox,
  intent: z.enum(["enquiry", "quotation"]),
});

export type QuickEnquirySubmission = z.infer<typeof quickEnquirySubmissionSchema>;
export const quickExtractionFormSchema = quickExtractionSchema;
