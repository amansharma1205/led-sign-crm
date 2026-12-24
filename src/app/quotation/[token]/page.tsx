import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuotationDocument } from "@/components/quotation-document";
import { getQuotationBranding } from "@/lib/quotation-branding";
import { humanize } from "@/lib/lead-options";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customer quotation", robots: { index: false, follow: false } };

function money(value: { toString(): string } | null) { return value === null ? "Pending" : `₹${Number(value.toString()).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }
function date(value: Date | null) { return value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(value) : "Not specified"; }
function dateTime(value: Date) { return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(value); }

export default async function PublicQuotationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) notFound();
  const quote = await prisma.quotation.findFirst({
    where: { publicAccessToken: token, publicAccessRevokedAt: null },
    select: {
      id: true, quotationNumber: true, version: true, status: true, createdAt: true, updatedAt: true, validUntil: true,
      customerName: true, companyName: true, customerPhone: true, customerEmail: true, billingAddress: true,
      installationLocation: true, screenType: true, environment: true, pixelPitch: true, screenWidth: true,
      screenHeight: true, screenArea: true, cabinetQuantity: true, cabinetDimensions: true, refreshRate: true,
      screenDimensionUnit: true,
      controllerDetails: true, projectDescription: true, paymentTerms: true, warranty: true, subtotal: true, discountAmount: true, taxableAmount: true,
      taxRate: true, taxAmount: true, totalAmount: true, pendingFields: true, viewedAt: true,
      lead: { select: { contact: { select: { firstName: true, lastName: true, mobile: true, phone: true, email: true } }, company: { select: { name: true, address: true } } } },
      items: { orderBy: { sortOrder: "asc" }, select: { description: true, category: true, quantity: true, unitCost: true, lineTotal: true } },
      revisions: { select: { id: true } },
    },
  });
  if (!quote) notFound();

  if (!quote.viewedAt) {
    const now = new Date();
    await prisma.quotation.updateMany({
      where: { id: quote.id, viewedAt: null, publicAccessRevokedAt: null },
      data: { viewedAt: now, ...(quote.status === "SENT" ? { status: "VIEWED" } : {}) },
    });
  }

  const data = {
    number: quote.quotationNumber,
    version: quote.version,
    revision: quote.revisions.length + 1,
    createdAt: date(quote.createdAt),
    updatedAt: dateTime(quote.updatedAt),
    validUntil: date(quote.validUntil),
    customerName: quote.customerName || `${quote.lead.contact?.firstName ?? ""} ${quote.lead.contact?.lastName ?? ""}`.trim(),
    companyName: quote.companyName || quote.lead.company?.name || "",
    phone: quote.customerPhone || quote.lead.contact?.mobile || quote.lead.contact?.phone || "",
    email: quote.customerEmail || quote.lead.contact?.email || "",
    billingAddress: quote.billingAddress || quote.lead.company?.address || "",
    installationLocation: quote.installationLocation || "",
    screenType: quote.screenType || "LED Signage Project",
    environment: quote.environment ? humanize(quote.environment) : "",
    pixelPitch: quote.pixelPitch || "",
    screenWidth: quote.screenWidth?.toString() || "",
    screenHeight: quote.screenHeight?.toString() || "",
    screenUnit: quote.screenDimensionUnit?.toLowerCase() || "m",
    screenArea: quote.screenArea?.toString() || "",
    cabinetQuantity: quote.cabinetQuantity?.toString() || "",
    cabinetDimensions: quote.cabinetDimensions || "",
    refreshRate: quote.refreshRate || "",
    controllerDetails: quote.controllerDetails || "",
    projectDescription: quote.projectDescription || "",
    paymentTerms: quote.paymentTerms || "",
    warranty: quote.warranty || "",
    items: quote.items.map((item) => ({ description: item.description, category: humanize(item.category), quantity: item.quantity.toString(), unitCost: money(item.unitCost), lineTotal: money(item.lineTotal) })),
    subtotal: Number(quote.subtotal),
    discount: Number(quote.discountAmount),
    taxable: Number(quote.taxableAmount),
    taxRate: quote.taxRate === null ? null : Number(quote.taxRate),
    taxAmount: quote.taxAmount === null ? null : Number(quote.taxAmount),
    total: quote.totalAmount === null ? null : Number(quote.totalAmount),
    pendingFields: quote.pendingFields,
    draft: quote.status === "DRAFT",
  };
  const expired = quote.validUntil !== null && quote.validUntil.getTime() < new Date().setHours(0, 0, 0, 0);

  return <main className="min-h-screen bg-[#f5f7f5] px-3 py-6 sm:px-6 sm:py-10"><div className="mx-auto max-w-[900px]"><div className="mb-4 rounded-2xl border border-slate-200 bg-white px-4 py-3 sm:flex sm:items-center sm:justify-between"><div><p className="text-sm font-semibold text-slate-900">Quotation {quote.quotationNumber}</p><p className="mt-0.5 text-xs text-slate-500">Valid until {date(quote.validUntil)}</p></div><span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold sm:mt-0 ${expired || quote.status === "DRAFT" ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>{expired ? "Validity period ended" : quote.status === "DRAFT" ? "Draft · subject to confirmation" : "Quotation available"}</span></div><QuotationDocument data={data} branding={getQuotationBranding()} /></div></main>;
}
