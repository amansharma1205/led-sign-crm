import Link from "next/link";
import { notFound } from "next/navigation";
import { duplicateQuotationAction, enableQuotationPublicAccessAction, revokeQuotationPublicAccessAction, updateQuotationStatusAction } from "@/app/quotations/actions";
import { PublicQuotationAccess } from "@/components/public-quotation-access";
import { assertCanAccessLead, requireSalesEmployee } from "@/lib/auth";
import { QuotationDocument } from "@/components/quotation-document";
import { humanize } from "@/lib/lead-options";
import { getQuotationBranding } from "@/lib/quotation-branding";
import { getPublicQuotationUrl } from "@/lib/public-quotation-url";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
function money(value: { toString(): string } | null) { return value === null ? "Pending" : `₹${Number(value.toString()).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }
function date(value: Date | null) { return value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(value) : "—"; }
function dateTime(value: Date) { return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(value); }

export default async function QuotationDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const employee = await requireSalesEmployee();
  const quote = await prisma.quotation.findUnique({ where: { id }, include: { lead: { include: { contact: true, company: true } }, items: { orderBy: { sortOrder: "asc" } }, revisions: { orderBy: { revision: "desc" }, include: { changedBy: { select: { name: true } } } } } });
  if (!quote) notFound();
  await assertCanAccessLead(quote.leadId, employee);
  const documentData = {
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
  const branding = getQuotationBranding();
  const publicUrl = quote.publicAccessToken && !quote.publicAccessRevokedAt ? getPublicQuotationUrl(quote.publicAccessToken) : null;
  return <div className="space-y-5"><header className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs text-slate-500"><Link href="/quotations" className="hover:text-emerald-700">Quotations</Link> / {quote.quotationNumber}</p><p className="text-sm font-medium text-emerald-700">{quote.lead.enquiryNumber} · Version {quote.version}</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">{quote.quotationNumber}</h1><p className="mt-1 text-sm text-slate-500">{quote.customerName || quote.lead.contact?.firstName} {quote.companyName || quote.lead.company?.name ? `· ${quote.companyName || quote.lead.company?.name}` : ""}</p></div><div className="flex flex-wrap gap-2"><Link href={`/quotations/${quote.id}/edit`} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">Edit quotation</Link><form action={duplicateQuotationAction.bind(null, quote.id)}><button className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">Duplicate</button></form><Link href={`/quotations/new?lead=${quote.leadId}`} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white">New for lead</Link></div></header>
    {query.error === "incomplete" && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Complete the pending quotation details before sending or accepting it.</p>}
    <PublicQuotationAccess url={publicUrl} revoked={!!quote.publicAccessRevokedAt} whatsappNumber={quote.customerPhone || quote.lead.contact?.mobile || quote.lead.contact?.phone || ""} quotationNumber={quote.quotationNumber} customerName={quote.customerName || quote.lead.contact?.firstName || ""} totalAmount={quote.totalAmount === null ? "Pending confirmation" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(quote.totalAmount))} enableAction={enableQuotationPublicAccessAction.bind(null, quote.id)} revokeAction={revokeQuotationPublicAccessAction.bind(null, quote.id)} />
    <QuotationDocument data={documentData} branding={branding} />
    <div className="grid gap-4 lg:grid-cols-[1.4fr_0.8fr]"><section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Quotation summary</h2><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{humanize(quote.status)}</span></div><div className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><p><span className="text-slate-500">Customer</span><br />{quote.customerName || "—"}</p><p><span className="text-slate-500">Phone / email</span><br />{quote.customerPhone || "—"} · {quote.customerEmail || "—"}</p><p><span className="text-slate-500">Billing address</span><br />{quote.billingAddress || "—"}</p><p><span className="text-slate-500">Installation location</span><br />{quote.installationLocation || "—"}</p><p><span className="text-slate-500">Project</span><br />{quote.screenType || "LED signage"} · {quote.environment ? humanize(quote.environment) : "Environment not set"}</p><p><span className="text-slate-500">Screen specification</span><br />{quote.screenWidth?.toString() ?? "—"} × {quote.screenHeight?.toString() ?? "—"} {quote.screenDimensionUnit?.toLowerCase() ?? "unit pending"}{quote.screenArea ? ` · ${quote.screenArea.toString()} ${quote.screenDimensionUnit?.toLowerCase() ?? "unit"}²` : ""} · {quote.pixelPitch || "Pitch not set"}</p><p><span className="text-slate-500">Cabinets</span><br />{quote.cabinetQuantity ?? "—"}{quote.cabinetDimensions ? ` · ${quote.cabinetDimensions}` : ""}</p><p><span className="text-slate-500">Refresh / controller</span><br />{quote.refreshRate || "—"} · {quote.controllerDetails || "—"}</p></div>{quote.projectDescription && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{quote.projectDescription}</p>}</section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-sm font-semibold">Status and dates</h2><form action={updateQuotationStatusAction.bind(null, quote.id)} className="mt-4 flex gap-2"><select name="status" defaultValue={quote.status} className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm">{["DRAFT", "SENT", "VIEWED", "ACCEPTED", "REJECTED", "EXPIRED"].map((status) => <option key={status} value={status}>{humanize(status)}</option>)}</select><button className="rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white">Update</button></form><dl className="mt-4 grid grid-cols-2 gap-3 text-xs"><div><dt className="text-slate-500">Created</dt><dd className="mt-1 font-medium">{date(quote.createdAt)}</dd></div><div><dt className="text-slate-500">Valid until</dt><dd className="mt-1 font-medium">{date(quote.validUntil)}</dd></div><div><dt className="text-slate-500">Sent</dt><dd className="mt-1 font-medium">{date(quote.sentAt)}</dd></div><div><dt className="text-slate-500">Viewed</dt><dd className="mt-1 font-medium">{date(quote.viewedAt)}</dd></div><div><dt className="text-slate-500">Accepted</dt><dd className="mt-1 font-medium">{date(quote.acceptedAt)}</dd></div><div><dt className="text-slate-500">Rejected</dt><dd className="mt-1 font-medium">{date(quote.rejectedAt)}</dd></div></dl></section></div>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold">Itemised offer</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Description</th><th className="px-4 py-3">Qty</th><th className="px-4 py-3 text-right">Unit price</th><th className="px-5 py-3 text-right">Amount</th></tr></thead><tbody className="divide-y divide-slate-100">{quote.items.map((item) => <tr key={item.id}><td className="px-5 py-3">{item.description}</td><td className="px-4 py-3">{item.quantity.toString()}</td><td className="px-4 py-3 text-right">{money(item.unitCost)}</td><td className="px-5 py-3 text-right font-medium">{money(item.lineTotal)}</td></tr>)}</tbody></table></div><div className="ml-auto max-w-sm space-y-2 px-5 py-5 text-sm"><div className="flex justify-between"><span>Subtotal</span><span>{money(quote.subtotal)}</span></div><div className="flex justify-between"><span>Discount</span><span>− {money(quote.discountAmount)}</span></div><div className="flex justify-between"><span>Taxable amount</span><span>{money(quote.taxableAmount)}</span></div><div className="flex justify-between"><span>GST ({quote.taxRate === null ? "pending" : `${quote.taxRate.toString()}%`})</span><span>{money(quote.taxAmount)}</span></div><div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold"><span>Grand total</span><span>{money(quote.totalAmount)}</span></div></div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="text-sm font-semibold">Revision history</h2>{quote.revisions.length === 0 ? <p className="mt-2 text-sm text-slate-500">No changes recorded yet.</p> : <ul className="mt-3 divide-y divide-slate-100">{quote.revisions.map((revision) => <li key={revision.id} className="flex justify-between gap-3 py-2 text-sm"><span>Revision {revision.revision}{revision.changedBy?.name ? ` · ${revision.changedBy.name}` : ""}</span><time className="text-slate-500">{date(revision.createdAt)}</time></li>)}</ul>}</section>
    </div>;
}
