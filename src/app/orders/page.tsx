import Link from "next/link";
import { requireEmployee, leadVisibilityWhere } from "@/lib/auth";
import { humanize } from "@/lib/lead-options";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export default async function OrdersPage() {
  const employee = await requireEmployee();
  const orders = await prisma.salesOrder.findMany({ where: employee.role === "PRODUCTION" ? { assignedToId: employee.id } : { lead: leadVisibilityWhere(employee) }, orderBy: { updatedAt: "desc" }, include: { lead: { include: { contact: true, company: true } }, quotation: { select: { quotationNumber: true } } } });
  const now = new Date();
  return <div className="space-y-6"><header><p className="text-sm font-medium text-emerald-700">Production and delivery</p><h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">Orders</h1><p className="mt-2 text-sm text-slate-500">Accepted enquiries move into design approval before production starts.</p></header>
    {orders.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center text-sm text-slate-500">No production orders yet.</div> : <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[760px] text-left"><thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Quotation</th><th className="px-4 py-3">Production stage</th><th className="px-4 py-3">Payment</th><th className="px-5 py-3 text-right">Value</th></tr></thead><tbody className="divide-y divide-slate-100">{orders.map((order) => { const overdue = order.paymentDueAt && order.paymentDueAt < now && ["ADVANCE_REQUESTED", "PARTIALLY_PAID", "OVERDUE"].includes(order.paymentStatus); return <tr key={order.id}><td className="px-5 py-4"><Link className="font-semibold text-emerald-700 hover:underline" href={`/orders/${order.id}`}>{order.orderNumber}</Link></td><td className="px-4 py-4 text-sm text-slate-700">{order.lead.contact?.firstName} {order.lead.contact?.lastName}<p className="text-xs text-slate-500">{order.lead.company?.name ?? order.lead.enquiryNumber}</p></td><td className="px-4 py-4 text-sm text-slate-600">{order.quotation?.quotationNumber ?? "—"}</td><td className="px-4 py-4 text-sm text-slate-700">{humanize(order.stage)}</td><td className="px-4 py-4 text-sm text-slate-700">{overdue ? "Overdue" : humanize(order.paymentStatus)}</td><td className="px-5 py-4 text-right text-sm text-slate-700">₹{Number(order.orderValue).toLocaleString("en-IN")}</td></tr>; })}</tbody></table></div>}
  </div>;
}
