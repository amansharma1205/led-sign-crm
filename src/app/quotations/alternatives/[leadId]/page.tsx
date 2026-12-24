import Link from "next/link";
import { notFound } from "next/navigation";
import { QuotationAlternativesDocument } from "@/components/quotation-alternatives-document";
import { assertCanAccessLead, requireSalesEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function QuotationAlternativesPage({ params }: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await params;
  const employee = await requireSalesEmployee();
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, include: { contact: true, company: true, quotations: { orderBy: { version: "asc" }, include: { items: { orderBy: { sortOrder: "asc" } } } } } });
  if (!lead) notFound();
  await assertCanAccessLead(lead.id, employee);

  const options = new Map<string, (typeof lead.quotations)[number]>();
  for (const quote of lead.quotations) {
    const match = quote.projectDescription?.match(/Alternative:\s*(Wall mounted|Pole mounted)/i);
    if (!match) continue;
    const type = match[1]!.toLowerCase().startsWith("wall") ? "wall" : "pole";
    const previous = options.get(type);
    if (!previous || quote.version > previous.version) options.set(type, quote);
  }
  const quotations = [options.get("wall"), options.get("pole")].filter((quote): quote is NonNullable<typeof quote> => !!quote);
  if (quotations.length === 0) notFound();
  const first = quotations[0]!;
  const dimensionUnit = first.screenDimensionUnit?.toLowerCase() ?? "";
  const data = {
    customer: first.customerName ?? `${lead.contact?.firstName ?? ""} ${lead.contact?.lastName ?? ""}`.trim(),
    company: first.companyName ?? lead.company?.name ?? "",
    product: [first.environment === "OUTDOOR" ? "Outdoor" : first.environment === "INDOOR" ? "Indoor" : "", first.pixelPitch, first.screenType || "LED display"].filter(Boolean).join(" "),
    pitch: first.pixelPitch ?? "",
    width: first.screenWidth?.toString() ?? "",
    height: first.screenHeight?.toString() ?? "",
    unit: dimensionUnit,
    area: first.screenArea?.toString() ?? "",
    alternatives: quotations.map((quote) => ({
      id: quote.id,
      number: quote.quotationNumber,
      label: quote.projectDescription?.match(/Alternative:\s*(Wall mounted|Pole mounted)/i)?.[1] ?? "Mounting option",
      total: quote.totalAmount?.toNumber() ?? null,
      taxRate: quote.taxRate?.toNumber() ?? null,
      pending: quote.pendingFields,
      items: quote.items.map((item) => ({ description: item.description, amount: item.lineTotal.toNumber() })),
    })),
  };

  return <div className="mx-auto max-w-5xl space-y-4"><header><p className="text-xs text-slate-500"><Link href={`/leads/${lead.id}`} className="hover:text-emerald-700">{lead.enquiryNumber}</Link> / Quotation alternatives</p><h1 className="mt-1 text-2xl font-semibold tracking-tight">Combined customer preview</h1><p className="mt-1 text-sm text-slate-500">One shareable layout for the separate wall and pole draft quotations.</p></header><QuotationAlternativesDocument data={data} /><div className="flex flex-wrap gap-2">{quotations.map((quote) => <Link key={quote.id} href={`/quotations/${quote.id}`} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">Open {quote.quotationNumber}</Link>)}</div></div>;
}
