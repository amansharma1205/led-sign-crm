import Link from "next/link";
import { LeadForm } from "@/components/lead-form";
import { createLeadAction } from "../actions";
import { requireSalesEmployee } from "@/lib/auth";

export default async function NewLeadPage() {
  await requireSalesEmployee();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-500">
          <Link href="/leads" className="hover:text-emerald-700">Enquiries</Link><span aria-hidden="true">/</span><span className="text-slate-800">New enquiry</span>
        </div>
        <p className="text-sm font-medium text-emerald-700">Capture a new customer request</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">Add new enquiry</h1>
        <p className="mt-2 text-sm text-slate-500">Record the customer, board specification, and the next follow-up.</p>
      </div>
      <LeadForm action={createLeadAction} />
    </div>
  );
}
