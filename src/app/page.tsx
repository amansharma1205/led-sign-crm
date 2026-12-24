import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { humanize, statusColors } from "@/lib/lead-options";
import { leadVisibilityWhere, requireSalesEmployee } from "@/lib/auth";

export const dynamic = "force-dynamic";

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function getLeadName(lead: { contact: { firstName: string; lastName: string | null } | null; company: { name: string } | null }) {
  const person = lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName ?? ""}`.trim() : "Unnamed contact";
  return { person, company: lead.company?.name ?? "Individual customer" };
}

function istDayBounds(now: Date) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const start = new Date(`${date}T00:00:00+05:30`);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

export default async function DashboardPage() {
  const employee = await requireSalesEmployee();
  const visibleLeads = { archivedAt: null, ...leadVisibilityWhere(employee) };
  const now = new Date();
  const { start: todayStart, end: tomorrowStart } = istDayBounds(now);
  const followVisibility = employee.role === "ADMIN" || employee.role === "MANAGER" ? {} : { OR: [{ assignedToId: employee.id }, { createdById: employee.id }] };
  const [totalEnquiries, newLeads, quotationsSent, ordersWon, pendingFollowUps, recentLeads, statuses, groupedCounts, dueToday, overdue, upcoming, callsToday, awaitingResponse, recentlyUpdated, unassignedLeads] = await Promise.all([
    prisma.lead.count({ where: visibleLeads }),
    prisma.lead.count({ where: { ...visibleLeads, status: { is: { code: "NEW" } } } }),
    prisma.quotation.count({ where: { status: "SENT", lead: visibleLeads } }),
    prisma.salesOrder.count({ where: { lead: { is: { ...visibleLeads, status: { is: { isWon: true } } } } } }),
    prisma.followUp.count({ where: { status: "PENDING", ...(employee.role === "ADMIN" || employee.role === "MANAGER" ? {} : { OR: [{ assignedToId: employee.id }, { createdById: employee.id }] }) } }),
    prisma.lead.findMany({
      where: visibleLeads,
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: {
        contact: { select: { firstName: true, lastName: true } },
        company: { select: { name: true } },
        status: { select: { code: true, name: true } },
        requirements: { take: 1, select: { boardType: true } },
      },
    }),
    prisma.leadStatus.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    prisma.lead.groupBy({ by: ["statusId"], where: visibleLeads, _count: { _all: true } }),
    prisma.followUp.count({ where: { ...followVisibility, status: "PENDING", dueAt: { gte: todayStart, lt: tomorrowStart } } }),
    prisma.followUp.count({ where: { ...followVisibility, status: "PENDING", dueAt: { lt: todayStart } } }),
    prisma.followUp.count({ where: { ...followVisibility, status: "PENDING", dueAt: { gte: tomorrowStart } } }),
    prisma.activity.count({ where: { type: { in: ["INCOMING_CALL", "OUTGOING_CALL", "CALL"] }, occurredAt: { gte: todayStart, lt: tomorrowStart }, lead: visibleLeads } }),
    prisma.lead.count({ where: { ...visibleLeads, status: { is: { code: { in: ["CONTACTED", "QUOTATION_SENT", "NEGOTIATION"] } } }, followUps: { none: { status: "PENDING" } } } }),
    prisma.lead.findMany({ where: visibleLeads, orderBy: { updatedAt: "desc" }, take: 5, select: { id: true, enquiryNumber: true, updatedAt: true, contact: { select: { firstName: true, lastName: true } }, company: { select: { name: true } }, status: { select: { name: true } } } }),
    prisma.lead.findMany({ where: { archivedAt: null, assignedToId: null }, orderBy: { createdAt: "asc" }, take: 5, select: { id: true, enquiryNumber: true, title: true, sourceLabel: true, createdAt: true, contact: { select: { firstName: true, lastName: true } }, company: { select: { name: true } }, status: { select: { name: true } } } }),
  ]);

  const countByStatus = new Map(groupedCounts.map((row) => [row.statusId, row._count._all]));
  const maxStatusCount = Math.max(1, ...statuses.map((status) => countByStatus.get(status.id) ?? 0));
  const cards = [
    { label: "Total enquiries", value: totalEnquiries.toLocaleString("en-IN"), note: "All active enquiries", icon: "↗", tone: "text-slate-700 bg-slate-100" },
    { label: "New leads", value: newLeads.toLocaleString("en-IN"), note: "Awaiting first contact", icon: "✳", tone: "text-sky-700 bg-sky-50" },
    { label: "Quotations sent", value: quotationsSent.toLocaleString("en-IN"), note: "Sent to customers", icon: "▧", tone: "text-violet-700 bg-violet-50" },
    { label: "Orders won", value: ordersWon.toLocaleString("en-IN"), note: "Converted enquiries", icon: "✓", tone: "text-emerald-700 bg-emerald-50" },
    { label: "Pending follow-ups", value: pendingFollowUps.toLocaleString("en-IN"), note: "Open tasks", icon: "◷", tone: "text-amber-800 bg-amber-50" },
  ];

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-emerald-700">Sales overview</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">Dashboard</h1>
          <p className="mt-2 text-sm text-slate-500">A live view of customer enquiries and your signage pipeline.</p>
        </div>
        <Link href="/leads/new" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800">
          <span className="text-lg leading-none" aria-hidden="true">+</span> Add enquiry
        </Link>
      </div>

      <section aria-label="CRM summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <article key={card.label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-medium text-slate-500">{card.label}</p>
              <span className={`flex size-9 items-center justify-center rounded-xl text-base font-semibold ${card.tone}`} aria-hidden="true">{card.icon}</span>
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">{card.value}</p>
            <p className="mt-1.5 text-xs text-slate-500">{card.note}</p>
          </article>
        ))}
      </section>

      <section aria-label="Follow-up and sales reminders" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Follow-ups due today", count: dueToday, href: "/follow-ups?view=today", tone: "border-amber-200 bg-amber-50" },
          { label: "Overdue follow-ups", count: overdue, href: "/follow-ups?view=overdue", tone: "border-rose-200 bg-rose-50" },
          { label: "Upcoming follow-ups", count: upcoming, href: "/follow-ups?view=upcoming", tone: "border-sky-200 bg-sky-50" },
          { label: "Calls made today", count: callsToday, href: "/leads?activity=calls-today", tone: "border-violet-200 bg-violet-50" },
          { label: "Awaiting customer response", count: awaitingResponse, href: "/leads?awaiting=1", tone: "border-slate-200 bg-white" },
        ].map((item) => <Link key={item.label} href={item.href} className={`rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-sm ${item.tone}`}><p className="text-xs font-semibold text-slate-600">{item.label}</p><p className="mt-2 text-2xl font-semibold text-slate-950">{item.count.toLocaleString("en-IN")}</p></Link>)}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,0.9fr)]">
        <article className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Recent enquiries</h2>
              <p className="mt-1 text-xs text-slate-500">Latest customer requests received</p>
            </div>
            <Link href="/leads" className="text-xs font-semibold text-emerald-700 hover:text-emerald-800">View all <span aria-hidden="true">→</span></Link>
          </div>
          {recentLeads.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-xl text-emerald-700" aria-hidden="true">▤</div>
              <h3 className="mt-4 text-sm font-semibold text-slate-900">No enquiries yet</h3>
              <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">Add your first signage enquiry to start tracking customer requirements.</p>
              <Link href="/leads/new" className="mt-4 inline-flex text-sm font-semibold text-emerald-700 hover:text-emerald-800">Add an enquiry <span className="ml-1" aria-hidden="true">→</span></Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr><th className="px-6 py-3">Customer</th><th className="px-4 py-3">Board type</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Source</th><th className="px-6 py-3 text-right">Received</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentLeads.map((lead) => {
                    const name = getLeadName(lead);
                    return (
                      <tr key={lead.id} className="transition hover:bg-slate-50/70">
                        <td className="px-6 py-4">
                          <Link href={`/leads/${lead.id}`} className="font-medium text-slate-900 hover:text-emerald-700">{name.person}</Link>
                          <p className="mt-1 text-xs text-slate-500">{name.company}</p>
                        </td>
                        <td className="px-4 py-4 text-sm text-slate-600">{lead.requirements[0]?.boardType ? humanize(lead.requirements[0].boardType) : "—"}</td>
                        <td className="px-4 py-4"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${statusColors[lead.status.code] ?? "bg-slate-100 text-slate-700 ring-slate-500/10"}`}>{lead.status.name}</span></td>
                        <td className="px-4 py-4 text-sm text-slate-600">{lead.sourceLabel || humanize(lead.sourceChannel)}</td>
                        <td className="px-6 py-4 text-right text-sm text-slate-500">{formatDate(lead.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Lead status summary</h2>
            <p className="mt-1 text-xs text-slate-500">Enquiries across your sales pipeline</p>
          </div>
          {totalEnquiries === 0 ? (
            <div className="mt-8 rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">Status counts will appear when enquiries are added.</div>
          ) : (
            <div className="mt-6 space-y-5">
              {statuses.map((status) => {
                const count = countByStatus.get(status.id) ?? 0;
                const percent = (count / maxStatusCount) * 100;
                return (
                  <div key={status.id}>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{status.name}</span>
                      <span className="tabular-nums text-slate-500">{count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mt-7 border-t border-slate-100 pt-5">
            <Link href="/leads" className="text-sm font-semibold text-emerald-700 hover:text-emerald-800">Open enquiries <span aria-hidden="true">→</span></Link>
          </div>
        </article>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-900">Recently updated enquiries</h2><p className="mt-1 text-xs text-slate-500">Latest customer and pipeline changes</p></div><Link href="/leads" className="text-xs font-semibold text-emerald-700">View all →</Link></div><ul className="mt-4 divide-y divide-slate-100">{recentlyUpdated.map((lead) => <li key={lead.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><Link href={`/leads/${lead.id}`} className="text-sm font-semibold text-slate-800 hover:text-emerald-700">{lead.contact ? [lead.contact.firstName, lead.contact.lastName].filter(Boolean).join(" ") : lead.enquiryNumber}<span className="ml-2 text-xs font-normal text-slate-500">{lead.company?.name ?? lead.enquiryNumber}</span></Link><span className="text-xs text-slate-500">{lead.status.name} · {formatDate(lead.updatedAt)}</span></li>)}</ul></section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between"><div><h2 className="text-sm font-semibold text-slate-900">Open enquiries to pick up</h2><p className="mt-1 text-xs text-slate-500">Unassigned enquiries are shared with the sales team.</p></div><Link href="/leads" className="text-xs font-semibold text-emerald-700">View all →</Link></div>{unassignedLeads.length ? <ul className="mt-3 divide-y divide-amber-100">{unassignedLeads.map((lead) => <li key={lead.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><Link href={`/leads/${lead.id}`} className="text-sm font-semibold text-slate-800 hover:text-emerald-700">{lead.contact ? [lead.contact.firstName, lead.contact.lastName].filter(Boolean).join(" ").trim() : lead.title || lead.enquiryNumber}</Link><p className="mt-1 text-xs text-slate-500">{lead.company?.name ?? lead.enquiryNumber} · {lead.sourceLabel ?? "Enquiry"} · {lead.status.name}</p></div><Link href={`/leads/${lead.id}`} className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50">Review and pick up</Link></li>)}</ul> : <p className="mt-4 text-sm text-slate-500">No unassigned enquiries right now.</p>}</section>
    </div>
  );
}
