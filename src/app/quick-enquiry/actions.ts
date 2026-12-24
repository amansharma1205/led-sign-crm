"use server";

import { Prisma } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSalesEmployee } from "@/lib/auth";
import { extractQuickEnquiry } from "@/lib/quick-enquiry-ai";
import { createQuickEnquiryRecords, findHistoricalQuotationReferences } from "@/lib/quick-enquiry-service";
import { quickExtractionSchema } from "@/lib/quick-enquiry-schema";
import { isValidCustomerPhone } from "@/lib/quick-enquiry-phone";
import { prisma } from "@/lib/prisma";
import { getPublicQuotationUrl } from "@/lib/public-quotation-url";

const inputSchema = z.object({
  customerName: z.string().trim().min(2, "Enter the customer name.").max(160),
  mobile: z.string().trim().min(1, "Enter a mobile number.").max(40).refine(isValidCustomerPhone, "Enter a valid Indian mobile or international number with country code."),
  requirementText: z.string().trim().min(5, "Enter the customer requirement.").max(5000),
  submissionId: z.uuid(),
});

export type QuickEnquiryCreateState = {
  error?: string;
  result?: {
    enquiryId: string; enquiryNumber: string; quotations: { quotationId: string; quotationNumber: string; publicUrl: string }[];
    extraction: z.infer<typeof quickExtractionSchema>; originalRequirement: string; subtotal: number;
    totalAmount: number | null; missing: string[]; historicalQuotes: Awaited<ReturnType<typeof findHistoricalQuotationReferences>>;
  };
};

function configuredGstRate() {
  const value = process.env.QUOTATION_DEFAULT_GST_RATE?.trim();
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : null;
}

export async function createQuickEnquiryAction(_previous: QuickEnquiryCreateState, formData: FormData): Promise<QuickEnquiryCreateState> {
  try {
    const employee = await requireSalesEmployee();
    const parsed = inputSchema.safeParse(Object.fromEntries(formData.entries()));
    if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the customer details." };
    const extracted = await extractQuickEnquiry(parsed.data.requirementText);
    const gstRate = extracted.gstRate ?? configuredGstRate();
    const extraction = quickExtractionSchema.parse({ ...extracted, gstRate });
    const gstRateSource = extracted.gstRate !== null ? "ai" : gstRate !== null ? "configured" : "";
    const created = await prisma.$transaction((tx) => createQuickEnquiryRecords(tx, {
      submissionId: parsed.data.submissionId,
      employeeId: employee.id,
      customer: { name: parsed.data.customerName, mobile: parsed.data.mobile, companyName: "", email: "", location: "", selectedContactId: null },
      originalDescription: parsed.data.requirementText,
      originalExtraction: extracted,
      confirmedExtraction: extraction,
      extractedAt: new Date(),
      gstRateSource,
    }));
    let historicalQuotes: Awaited<ReturnType<typeof findHistoricalQuotationReferences>> = [];
    try {
      historicalQuotes = await findHistoricalQuotationReferences(prisma, extraction);
    } catch (historyError) {
      console.error("[quick-enquiry] optional historical lookup failed", {
        errorType: historyError instanceof Error ? historyError.name : "UnknownError",
        code: historyError instanceof Prisma.PrismaClientKnownRequestError ? historyError.code : undefined,
      });
    }
    if (!created.quotations.length) throw new Error("Quotation creation did not complete.");
    const quotations = await Promise.all(created.quotations.map(async (item) => {
      const quote = await prisma.quotation.findUnique({ where: { id: item.id }, select: { publicAccessToken: true } });
      if (!quote?.publicAccessToken) throw new Error("The quotation public link could not be prepared.");
      return { quotationId: item.id, quotationNumber: item.quotationNumber, publicUrl: getPublicQuotationUrl(quote.publicAccessToken) };
    }));
    revalidatePath("/"); revalidatePath("/leads"); revalidatePath("/quotations");
    revalidatePath(`/leads/${created.leadId}`); for (const quote of quotations) revalidatePath(`/quotations/${quote.quotationId}`);
    return { result: {
      enquiryId: created.leadId, enquiryNumber: created.enquiryNumber,
      quotations, extraction, originalRequirement: parsed.data.requirementText, historicalQuotes,
      subtotal: 0, totalAmount: null, missing: ["Historical pricing lookup", "Price confirmation required", "Dimension unit", "GST rate"],
    } };
  } catch (error) {
    if (error instanceof Error && error.message === "AI_UNCONFIGURED") return { error: "AI analysis is unavailable. Configure OPENAI_API_KEY on the server." };
    if (error instanceof Error && error.message === "AI_INCOMPLETE") return { error: "AI analysis returned no complete result. Your enquiry was not created; please retry." };
    const apiStatus = typeof error === "object" && error !== null && "status" in error && typeof error.status === "number" ? error.status : undefined;
    const apiCode = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined;
    if (apiStatus) console.error("[quick-enquiry] provider failure", { apiStatus, apiCode });
    else console.error("[quick-enquiry] create failed", { errorType: error instanceof Error ? error.name : "UnknownError", code: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined, message: error instanceof Error ? error.message : "Unknown failure" });
    if (apiStatus) return { error: "AI analysis failed before saving. Check the server AI model and credentials, then retry." };
    if (error instanceof Prisma.PrismaClientKnownRequestError) return { error: `Database could not save this enquiry (${error.code}). Please retry; if it continues, share this code with your CRM administrator.` };
    return { error: error instanceof Error ? `Could not complete Quick Enquiry: ${error.message}` : "Could not complete Quick Enquiry due to an unknown server error. Please retry." };
  }
}
