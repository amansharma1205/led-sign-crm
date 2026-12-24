import Link from "next/link";
import { notFound } from "next/navigation";
import { humanize, statusColors } from "@/lib/lead-options";
import { assertCanAccessLead, requireSalesEmployee } from "@/lib/auth";
import { canManageAllEmployees } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assignLeadAction, claimLeadAction, logInteractionAction, updateLeadStatusAction } from "../interaction-actions";
import { convertLeadToOrderAction, markLeadWonWithoutQuotationAction } from "../order-actions";

export const dynamic = "force-dynamic";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

function formatMoney(value: { toString(): string } | null) {
  return value ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value.toString())) : "Not estimated";
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>{action}
      </div>
      {children}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1.5 text-sm font-medium text-slate-800">{value || "—"}</dd></div>;
}

export default async function LeadDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string }> }) {
  const { id } = await params;
  const messages = await searchParams;
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(id, employee);
  const [lead, statuses, employees] = await Promise.all([prisma.lead.findUnique({
    where: { id },
    include: {
      contact: true,
      company: true,
      assignedTo: { select: { id: true, name: true } },
      status: true,
      requirements: { orderBy: { createdAt: "asc" }, include: { referenceFiles: true } },
      followUps: { orderBy: { dueAt: "asc" } },
      activities: { orderBy: { occurredAt: "desc" }, take: 30, include: { actor: { select: { name: true } } } },
      quotations: { orderBy: { createdAt: "desc" }, take: 5 },
      orders: { orderBy: { createdAt: "desc" }, take: 5 },
    },
  }), prisma.leadStatus.findMany({ where: { isActive: true, code: { not: "WON" } }, orderBy: { sortOrder: "asc" } }), prisma.user.findMany({ where: { isActive: true, role: { not: "PRODUCTION" }, ...(canManageAllEmployees(employee) ? {} : { id: employee.id }) }, select: { id: true, name: true }, orderBy: { name: "asc" } })]);
  if (!lead) notFound();

  const fullName = lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName ?? ""}`.trim() : "Unnamed contact";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-500"><Link href="/leads" className="hover:text-emerald-700">Enquiries</Link><span aria-hidden="true">/</span><span className="text-slate-800">{lead.enquiryNumber}</span></div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">{fullName}</h1>
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${statusColors[lead.status.code] ?? "bg-slate-100 text-slate-700 ring-slate-500/10"}`}>{lead.status.name}</span>
          </div>
          <p className="mt-2 text-sm text-slate-500">{lead.company?.name ?? "Individual customer"} · Created {formatDate(lead.createdAt)}</p>
          <p className="mt-1 text-xs font-medium text-slate-600">Assigned to: <span className="text-slate-900">{lead.assignedTo?.name ?? "Unassigned"}</span></p>
          {canManageAllEmployees(employee) && <form action={assignLeadAction.bind(null, lead.id)} className="mt-2 flex flex-wrap items-center gap-2"><label className="text-xs font-medium text-slate-600" htmlFor="lead-assignee">Enquiry assignee</label><select id="lead-assignee" name="assignedToId" defaultValue={lead.assignedToId ?? ""} className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700"><option value="">Unassigned</option>{employees.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select><button className="h-9 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800">Save assignee</button></form>}
        </div>
        <div className="flex flex-wrap gap-2">{!lead.assignedToId && <form action={claimLeadAction.bind(null, lead.id)}><button className="inline-flex h-10 items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">Pick up enquiry</button></form>}<a href="#log-interaction" className="inline-flex h-10 items-center justify-center rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">Log interaction</a><Link href={`/leads/${lead.id}/edit`} className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">Edit enquiry</Link></div>
      </div>

      {(messages.error || messages.saved) && <p role="status" className={`rounded-xl px-4 py-3 text-sm ${messages.error ? "border border-rose-200 bg-rose-50 text-rose-700" : "border border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{messages.error ? ({ interaction: "Check the interaction details and try again.", date: "Enter a valid date and time.", "followup-past": "The follow-up must be scheduled in the future.", assignee: "Choose an active sales employee.", "order-value": "Enter an order value greater than zero." } as Record<string, string>)[messages.error] || "That update could not be saved." : messages.saved === "interaction" ? "Interaction saved to the enquiry history." : messages.saved === "claimed" ? "Enquiry picked up and assigned to you." : messages.saved === "claim-taken" ? "Another team member already picked up this enquiry." : messages.saved === "assignment" ? "Enquiry assignee updated." : "Enquiry status updated."}</p>}

      <section id="log-interaction" className="scroll-mt-24 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5"><h2 className="text-base font-semibold text-slate-900">Log interaction</h2><p className="mt-1 text-sm text-slate-500">Record the conversation and optionally update status or schedule a reminder.</p></div>
        <form action={logInteractionAction.bind(null, lead.id)} className="grid gap-4 md:grid-cols-2">
          <label className="text-xs font-semibold text-slate-700">Interaction type<select name="type" required className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="OUTGOING_CALL">Outgoing phone call</option><option value="INCOMING_CALL">Incoming phone call</option><option value="WHATSAPP">WhatsApp</option><option value="EMAIL">Email</option><option value="MEETING">Meeting</option><option value="OTHER">Other</option></select></label>
          <label className="text-xs font-semibold text-slate-700">Date and time (IST)<input name="occurredAt" type="datetime-local" required defaultValue={new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).replace(" ", "T")} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
          <label className="text-xs font-semibold text-slate-700">Call outcome<select name="outcome" defaultValue="" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="">Choose outcome (optional)</option>{["No answer", "Call busy", "Customer asked to call later", "Customer interested", "Customer requested quotation", "Quotation discussed", "Customer agreed to proceed", "Customer requested changes", "Customer declined", "Other"].map((x) => <option key={x}>{x}</option>)}</select></label>
          {lead.status.code !== "WON" && <label className="text-xs font-semibold text-slate-700">Update enquiry status<select name="statusCode" defaultValue={lead.status.code} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">{statuses.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}</select></label>}
          <label className="text-xs font-semibold text-slate-700 md:col-span-2">Conversation notes<textarea name="notes" rows={3} maxLength={5000} placeholder="What did the customer say?" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal" /></label>
          <div className="md:col-span-2"><p className="mb-2 text-xs font-semibold text-slate-700">Schedule next follow-up (optional)</p><div className="grid gap-3 md:grid-cols-3"><label className="text-xs font-medium text-slate-600">Date and time (IST)<input name="followUpAt" type="datetime-local" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label><label className="text-xs font-medium text-slate-600">Reminder title<input name="followUpTitle" maxLength={120} placeholder="Call customer back" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label><label className="text-xs font-medium text-slate-600">Follow-up assigned employee<select name="assignedToId" defaultValue="" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal"><option value="">Myself</option>{employees.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label></div><label className="mt-3 block text-xs font-medium text-slate-600">Reminder details<textarea name="followUpDescription" rows={2} maxLength={2000} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal" /></label></div>
          <div className="md:col-span-2"><button className="h-10 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800">Save interaction</button></div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-sm font-semibold text-slate-900">Enquiry status</h2><p className="mt-1 text-xs text-slate-500">Status changes are recorded in the activity history.</p></div>{lead.status.code === "WON" ? <span className="text-sm font-semibold text-emerald-700">Won — linked to an order</span> : <form action={updateLeadStatusAction.bind(null, lead.id)} className="flex gap-2"><select name="statusCode" defaultValue={lead.status.code} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm">{statuses.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}</select><button className="rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Update</button></form>}</div></section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]">
        <div className="space-y-5">
          <Section title="Signage requirements">
            {lead.requirements.length === 0 ? <p className="text-sm text-slate-500">No signage specification has been added.</p> : (
              <div className="space-y-6">
                {lead.requirements.map((requirement, index) => (
                  <div key={requirement.id} className={index ? "border-t border-slate-100 pt-5" : ""}>
                    {lead.requirements.length > 1 && <p className="mb-4 text-xs font-semibold text-slate-500">Board {index + 1}</p>}
                    <dl className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
                      <Detail label="Board type" value={requirement.boardType ? humanize(requirement.boardType) : "Not specified"} />
                      <Detail label="Installation" value={requirement.installationEnvironment ? humanize(requirement.installationEnvironment) : "—"} />
                      <Detail label="Dimensions" value={requirement.width && requirement.height ? `${requirement.width.toString()} × ${requirement.height.toString()} ${requirement.dimensionUnit?.toLowerCase() ?? ""}` : "Not provided"} />
                      <Detail label="Quantity" value={requirement.quantity} />
                      <Detail label="Material" value={requirement.materialRequirements} />
                      <Detail label="Lighting" value={requirement.lightingRequirements} />
                      <Detail label="Installation location" value={requirement.installationAddress} />
                      <Detail label="Estimated order value" value={formatMoney(lead.estimatedValue)} />
                    </dl>
                    <div className="mt-5 rounded-xl bg-slate-50 p-4">
                      <p className="text-xs font-semibold text-slate-500">Customer requirements</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{requirement.customerRequirements || lead.customerNotes || "No additional requirements provided."}</p>
                    </div>
                    {requirement.referenceFiles.length > 0 && (
                      <div className="mt-4">
                        <p className="mb-2 text-xs font-semibold text-slate-500">Reference files</p>
                        <ul className="space-y-1">{requirement.referenceFiles.map((file) => <li key={file.id} className="text-sm text-emerald-700">{file.fileName}</li>)}</ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Activity">
            {lead.activities.length === 0 ? <p className="text-sm text-slate-500">No activity recorded yet.</p> : (
              <ol className="space-y-5">
                {lead.activities.map((activity) => (
                  <li key={activity.id} className="relative flex gap-3">
                    <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-semibold text-emerald-700" aria-hidden="true">{activity.type === "STATUS_CHANGE" ? "↗" : "•"}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-sm font-semibold text-slate-800">{activity.subject || humanize(activity.type)}</p>
                        <time className="text-xs text-slate-400">{formatDate(activity.occurredAt)}</time>
                      </div>
                      {activity.body && <p className="mt-1 text-sm leading-5 text-slate-600">{activity.body}</p>}
                      {activity.actor?.name && <p className="mt-1 text-[11px] text-slate-400">by {activity.actor.name}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <div className="space-y-5">
          <Section title="Customer">
            <dl className="grid gap-y-4">
              <Detail label="Name" value={fullName} />
              <Detail label="Company" value={lead.company?.name} />
              <Detail label="Phone" value={lead.contact?.mobile ?? lead.contact?.phone} />
              <Detail label="Email" value={lead.contact?.email} />
              <Detail label="Lead source" value={lead.sourceLabel || humanize(lead.sourceChannel)} />
              {lead.company?.gstin && <Detail label="GSTIN" value={lead.company.gstin} />}
            </dl>
          </Section>

          <Section title="Follow-ups" action={<Link href={`/leads/${lead.id}/edit`} className="text-xs font-semibold text-emerald-700 hover:text-emerald-800">Add reminder</Link>}>
            {lead.followUps.length === 0 ? <p className="text-sm text-slate-500">No follow-ups scheduled.</p> : (
              <ul className="space-y-3">
                {lead.followUps.map((followUp) => (
                  <li key={followUp.id} className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 p-3">
                    <div><p className="text-sm font-medium text-slate-800">{followUp.title}</p><p className="mt-1 text-xs text-slate-500">Due {formatDate(followUp.dueAt)}</p></div>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${followUp.completedAt ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>{followUp.completedAt ? "Done" : "Open"}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Commercial progress" action={<Link href={`/quotations/new?lead=${lead.id}`} className="text-xs font-semibold text-emerald-700 hover:text-emerald-800">Create quotation</Link>}>
            <div className="space-y-4">
              <div><p className="text-xs font-medium text-slate-500">Quotations</p><p className="mt-1 text-2xl font-semibold text-slate-900">{lead.quotations.length}</p><p className="text-xs text-slate-500">{lead.quotations[0] ? `${lead.quotations[0].quotationNumber} · ${humanize(lead.quotations[0].status)}` : "No quotation created"}</p></div>
              <div className="border-t border-slate-100 pt-4"><p className="text-xs font-medium text-slate-500">Production orders</p><p className="mt-1 text-2xl font-semibold text-slate-900">{lead.orders.length}</p><p className="text-xs text-slate-500">{lead.orders[0] ? `${lead.orders[0].orderNumber} · ${humanize(lead.orders[0].stage)}` : "No order created"}</p></div>
            </div>
          </Section>
          {lead.status.code !== "WON" && lead.quotations.some((quotation) => quotation.status === "SENT" || quotation.status === "ACCEPTED") && <Section title="Confirm customer acceptance">
            <p className="mb-4 text-sm text-slate-600">Create a linked order at Design Approval. Production does not start automatically. Record an advance request if applicable.</p>
            <form action={convertLeadToOrderAction.bind(null, lead.id)} className="space-y-3">
              <label className="block text-xs font-semibold text-slate-700">Accepted quotation<select name="quotationId" required className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal">{lead.quotations.filter((quotation) => quotation.status === "SENT" || quotation.status === "ACCEPTED").map((quotation) => <option key={quotation.id} value={quotation.id}>{quotation.quotationNumber} · ₹{Number(quotation.totalAmount).toLocaleString("en-IN")} · {quotation.status}</option>)}</select></label>
              <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Advance requested (INR)<input name="advance" type="number" min="0" step="0.01" defaultValue="0" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /><span className="mt-1 block text-[11px] font-normal text-slate-500">The requested amount is not treated as received.</span></label><label className="text-xs font-semibold text-slate-700">Advance due date (optional)<input name="dueAt" type="datetime-local" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label></div>
              <button className="h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">Mark Won and create order</button>
            </form>
          </Section>}
          {lead.status.code !== "WON" && lead.orders.length === 0 && !lead.quotations.some((quotation) => quotation.status === "SENT" || quotation.status === "ACCEPTED") && <Section title="Mark sale Won without a quotation">
            <p className="mb-4 text-sm text-slate-600">If the customer confirmed the sale without a recorded quotation, enter the agreed order value to create an order and track payments and installation.</p>
            <form action={markLeadWonWithoutQuotationAction.bind(null, lead.id)} className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-slate-700">Agreed order value (INR)<input name="orderValue" type="number" min="0.01" step="0.01" required defaultValue={lead.estimatedValue?.toString() ?? ""} className="mt-1.5 h-10 w-56 rounded-xl border border-slate-200 px-3 text-sm font-normal" /></label>
              <button className="h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">Mark Won and create order</button>
            </form>
          </Section>}
          {lead.orders.map((order) => <Section key={order.id} title="Production order"><Link href={`/orders/${order.id}`} className="font-semibold text-emerald-700 hover:underline">{order.orderNumber} · {humanize(order.stage)} · {humanize(order.paymentStatus)} →</Link></Section>)}
        </div>
      </div>
    </div>
  );
}
