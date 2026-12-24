import Link from "next/link";
import { notFound } from "next/navigation";
import { QuotationForm } from "@/components/quotation-form";
import { leadVisibilityWhere, requireSalesEmployee } from "@/lib/auth";
import { createQuotationAction } from "@/app/quotations/actions";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export default async function NewQuotationPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const employee = await requireSalesEmployee();
  const params = await searchParams;
  const leads = await prisma.lead.findMany({ where: { archivedAt: null, ...leadVisibilityWhere(employee) }, orderBy: { updatedAt: "desc" }, include: { contact: true, company: true } });
  if (params.lead && !leads.some((lead) => lead.id === params.lead)) notFound();
  const options = leads.map((lead) => ({ id: lead.id, label: `${lead.enquiryNumber} · ${lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName ?? ""}`.trim() : "Unnamed contact"}${lead.company ? ` · ${lead.company.name}` : ""}`, customerName: lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName ?? ""}`.trim() : "", companyName: lead.company?.name ?? "", customerPhone: lead.contact?.mobile ?? lead.contact?.phone ?? "", customerEmail: lead.contact?.email ?? "", billingAddress: lead.company?.address ?? "" }));
  const chosen = params.lead ? leads.find((lead) => lead.id === params.lead) : undefined;
  const initial: Record<string, string> = chosen ? { leadId: chosen.id, customerName: chosen.contact ? `${chosen.contact.firstName} ${chosen.contact.lastName ?? ""}`.trim() : "", companyName: chosen.company?.name ?? "", customerPhone: chosen.contact?.mobile ?? chosen.contact?.phone ?? "", customerEmail: chosen.contact?.email ?? "", billingAddress: chosen.company?.address ?? "", taxRate: "18" } : { taxRate: "18" };
  return <div className="mx-auto max-w-4xl space-y-5"><div><p className="mb-2 text-xs text-slate-500"><Link href="/quotations" className="hover:text-emerald-700">Quotations</Link> / New</p><h1 className="text-2xl font-semibold tracking-tight">New quotation</h1><p className="mt-1 text-sm text-slate-500">Choose a lead and enter the customer offer details.</p></div>{leads.length ? <QuotationForm leads={options} action={createQuotationAction} initial={initial} /> : <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Create an enquiry first to prepare a quotation. <Link href="/leads/new" className="font-semibold underline">Add enquiry</Link></div>}</div>;
}
