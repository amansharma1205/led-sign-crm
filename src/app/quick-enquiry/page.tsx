import { QuickEnquiryForm } from "@/components/quick-enquiry-form";
import { requireSalesEmployee } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function QuickEnquiryPage() {
  await requireSalesEmployee();
  return <div className="mx-auto max-w-3xl space-y-6"><header><p className="text-sm font-medium text-emerald-700">Fast enquiry workflow</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">AI Quick Enquiry</h1><p className="mt-2 max-w-2xl text-sm text-slate-500">Enter the customer and request once. AI creates a new enquiry and a draft quotation immediately; missing information can be completed later.</p></header><QuickEnquiryForm /></div>;
}
