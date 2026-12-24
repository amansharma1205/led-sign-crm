import Link from "next/link";
import { notFound } from "next/navigation";
import { QuotationForm } from "@/components/quotation-form";
import { updateQuotationAction } from "@/app/quotations/actions";
import { assertCanAccessLead, requireSalesEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export default async function EditQuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const employee = await requireSalesEmployee();
  const quote = await prisma.quotation.findUnique({ where: { id }, include: { lead: { include: { contact: true, company: true } } } });
  if (!quote) notFound();
  await assertCanAccessLead(quote.leadId, employee);
  const pending = new Set(quote.pendingFields);
  const contactName = quote.lead.contact ? `${quote.lead.contact.firstName} ${quote.lead.contact.lastName ?? ""}`.trim() : "";
  const leads = [{ id: quote.leadId, label: `${quote.lead.enquiryNumber} · ${contactName || "Unnamed contact"}${quote.lead.company ? ` · ${quote.lead.company.name}` : ""}`, customerName: contactName, companyName: quote.lead.company?.name ?? "", customerPhone: quote.lead.contact?.mobile ?? quote.lead.contact?.phone ?? "", customerEmail: quote.lead.contact?.email ?? "", billingAddress: quote.lead.company?.address ?? "" }];
  const initial: Record<string, string> = {
    leadId: quote.leadId, customerName: quote.customerName ?? contactName, companyName: quote.companyName ?? quote.lead.company?.name ?? "", customerPhone: quote.customerPhone ?? quote.lead.contact?.mobile ?? quote.lead.contact?.phone ?? "", customerEmail: quote.customerEmail ?? quote.lead.contact?.email ?? "", billingAddress: quote.billingAddress ?? quote.lead.company?.address ?? "", installationLocation: quote.installationLocation ?? "", screenType: quote.screenType ?? "", environment: quote.environment ?? "", pixelPitch: quote.pixelPitch ?? "", screenWidth: quote.screenWidth?.toString() ?? "", screenHeight: quote.screenHeight?.toString() ?? "", screenDimensionUnit: quote.screenDimensionUnit ?? "METER", cabinetQuantity: quote.cabinetQuantity?.toString() ?? "1", cabinetDimensions: quote.cabinetDimensions ?? "", refreshRate: quote.refreshRate ?? "", controllerDetails: quote.controllerDetails ?? "", projectDescription: quote.projectDescription ?? "", paymentTerms: quote.paymentTerms ?? "", warranty: quote.warranty ?? "", productUnitPrice: pending.has("Product / material price") ? "" : quote.cabinetQuantity ? (Number(quote.productAmount) / quote.cabinetQuantity).toFixed(2) : quote.productAmount.toString(), controllerAmount: pending.has("Controller price") ? "" : quote.controllerAmount.toString(), installationAmount: pending.has("Installation charges") ? "" : quote.installationAmount.toString(), transportationAmount: pending.has("Transportation charges") ? "" : quote.transportationAmount.toString(), additionalAmount: pending.has("Additional charges") ? "" : quote.additionalAmount.toString(), discountAmount: pending.has("Discount") ? "" : quote.discountAmount.toString(), taxRate: pending.has("GST rate") ? "" : quote.taxRate?.toString() ?? "18", validUntil: quote.validUntil?.toISOString().slice(0, 10) ?? "", customerNotes: quote.customerNotes ?? "",
  };
  return <div className="mx-auto max-w-4xl space-y-5"><div><p className="mb-2 text-xs text-slate-500"><Link href={`/quotations/${id}`} className="hover:text-emerald-700">{quote.quotationNumber}</Link> / Edit</p><h1 className="text-2xl font-semibold tracking-tight">Edit quotation</h1><p className="mt-1 text-sm text-slate-500">This quotation stays linked to its original enquiry. Saving records the previous version in revision history.</p></div><QuotationForm leads={leads} action={updateQuotationAction.bind(null, id)} initial={initial} lockedLeadLabel={leads[0]?.label} originalRequirement={quote.customerNotes ?? undefined} /></div>;
}
