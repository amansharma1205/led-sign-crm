import Link from "next/link";
import { notFound } from "next/navigation";
import { LeadForm, type LeadFormValues } from "@/components/lead-form";
import { updateLeadAction } from "../../actions";
import { assertCanAccessLead, requireSalesEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function EditLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(id, employee);
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: { contact: true, company: true, status: true, requirements: { orderBy: { createdAt: "asc" }, take: 1 } },
  });
  if (!lead) notFound();
  const requirement = lead.requirements[0];
  const customerName = [lead.contact?.firstName, lead.contact?.lastName].filter(Boolean).join(" ");
  const values: LeadFormValues = {
    customerName,
    companyName: lead.company?.name ?? "",
    phone: lead.contact?.mobile ?? lead.contact?.phone ?? "",
    email: lead.contact?.email ?? "",
    sourceLabel: lead.sourceLabel ?? "Other",
    boardType: requirement?.boardType ?? "",
    width: requirement?.width?.toString() ?? "",
    height: requirement?.height?.toString() ?? "",
    dimensionUnit: requirement?.dimensionUnit ?? "",
    installationEnvironment: requirement?.installationEnvironment ?? "",
    materialRequirements: requirement?.materialRequirements ?? "",
    lightingRequirements: requirement?.lightingRequirements ?? "",
    quantity: requirement?.quantity?.toString() ?? "",
    installationAddress: requirement?.installationAddress ?? "",
    customerRequirements: requirement?.customerRequirements ?? lead.customerNotes ?? "",
    estimatedValue: lead.estimatedValue?.toString() ?? "",
    statusCode: lead.status.code,
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-500">
          <Link href="/leads" className="hover:text-emerald-700">Enquiries</Link><span aria-hidden="true">/</span><Link href={`/leads/${lead.id}`} className="hover:text-emerald-700">{lead.enquiryNumber}</Link><span aria-hidden="true">/</span><span className="text-slate-800">Edit</span>
        </div>
        <p className="text-sm font-medium text-emerald-700">Update customer enquiry</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">Edit enquiry</h1>
        <p className="mt-2 text-sm text-slate-500">Changes are saved to the current enquiry record.</p>
      </div>
      <LeadForm action={updateLeadAction.bind(null, lead.id)} values={values} editing />
    </div>
  );
}
