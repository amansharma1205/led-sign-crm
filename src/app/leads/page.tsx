import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { leadVisibilityWhere, requireSalesEmployee } from "@/lib/auth";
import { humanize, statusColors } from "@/lib/lead-options";
import { updateLeadStatusAction } from "./interaction-actions";

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

const sourceOptions = [
  { value: "MANUAL", label: "Manual entry" },
  { value: "CSV_IMPORT", label: "CSV / Excel" },
  { value: "INDIAMART", label: "IndiaMART" },
] as const;

export default async function LeadsPage({ searchParams }: { searchParams: SearchParams }) {
  const employee = await requireSalesEmployee();
  const params = await searchParams;
  const q = (first(params.q) ?? "").trim().slice(0, 160);
  const source = first(params.source) ?? "";
  const selectedStatus = first(params.status) ?? "";
  const activityFilter = first(params.activity) ?? "";
  const awaitingFilter = first(params.awaiting) === "1";
  const sort = first(params.sort) === "oldest" ? "oldest" : "newest";
  const requestedPage = Math.max(1, Number.parseInt(first(params.page) ?? "1", 10) || 1);
  const statuses = await prisma.leadStatus.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });

  const conditions: Prisma.LeadWhereInput[] = [];
  if (q) {
    conditions.push({
      OR: [
        { enquiryNumber: { contains: q, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { contact: { is: { OR: [
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { mobile: { contains: q } },
          { phone: { contains: q } },
          { email: { contains: q, mode: "insensitive" } },
        ] } } },
        { company: { is: { name: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }
  if (sourceOptions.some((item) => item.value === source)) conditions.push({ sourceChannel: source as Prisma.EnumLeadSourceChannelFilter["equals"] });
  if (statuses.some((item) => item.code === selectedStatus)) conditions.push({ status: { is: { code: selectedStatus } } });
  if (awaitingFilter) conditions.push({ status: { is: { code: { in: ["CONTACTED", "QUOTATION_SENT", "NEGOTIATION"] } } }, followUps: { none: { status: "PENDING" } } });
  if (activityFilter === "calls-today") {
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const dayStart = new Date(`${date}T00:00:00+05:30`);
    conditions.push({ activities: { some: { type: { in: ["INCOMING_CALL", "OUTGOING_CALL", "CALL"] }, occurredAt: { gte: dayStart, lt: new Date(dayStart.getTime() + 86_400_000) } } } });
  }
  conditions.push(leadVisibilityWhere(employee));

  const where: Prisma.LeadWhereInput = { archivedAt: null, ...(conditions.length ? { AND: conditions } : {}) };
  const pageSize = 25;
  const total = await prisma.lead.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const leads = await prisma.lead.findMany({
    where,
    orderBy: { createdAt: sort === "oldest" ? "asc" : "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: {
      contact: { select: { firstName: true, lastName: true, mobile: true, phone: true, email: true } },
      company: { select: { name: true } },
      status: { select: { code: true, name: true } },
      requirements: { take: 1, select: { boardType: true } },
    },
  });
  const pageHref = (nextPage: number) => {
    const nextParams = new URLSearchParams();
    if (q) nextParams.set("q", q);
    if (source) nextParams.set("source", source);
    if (selectedStatus) nextParams.set("status", selectedStatus);
    if (sort !== "newest") nextParams.set("sort", sort);
    nextParams.set("page", String(nextPage));
    return `/leads?${nextParams.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-emerald-700">Customer pipeline</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">Enquiries</h1>
          <p className="mt-2 text-sm text-slate-500">Search and manage signage enquiries from every acquisition channel.</p>
        </div>
        <Link href="/leads/new" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800">
          <span className="text-lg leading-none" aria-hidden="true">+</span> Add enquiry
        </Link>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <form method="get" className="grid gap-3 border-b border-slate-100 p-4 md:grid-cols-[minmax(220px,1fr)_180px_190px_150px_auto_auto] md:items-end md:p-5">
          <label className="block text-xs font-semibold text-slate-700">Search enquiries
            <input type="search" name="q" defaultValue={q} placeholder="Name, phone, company…" className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 px-3 text-sm font-normal text-slate-900 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Source
            <select name="source" defaultValue={source} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-700 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10">
              <option value="">All sources</option>
              {sourceOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">Status
            <select name="status" defaultValue={selectedStatus} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-700 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10">
              <option value="">All statuses</option>
              {statuses.map((status) => <option key={status.id} value={status.code}>{status.name}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">Date
            <select name="sort" defaultValue={sort} className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-700 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10">
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
            </select>
          </label>
          <button type="submit" className="h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-800">Apply</button>
          <Link href="/leads" className="inline-flex h-10 items-center justify-center rounded-xl px-3 text-sm font-semibold text-slate-500 hover:bg-slate-100">Clear</Link>
        </form>

        <div className="flex items-center justify-between px-5 py-3 text-xs text-slate-500">
          <span>{total.toLocaleString("en-IN")} {total === 1 ? "enquiry" : "enquiries"}</span>
          {total > 0 && <span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</span>}
        </div>

        {leads.length === 0 ? (
          <div className="border-t border-slate-100 px-6 py-16 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-xl text-slate-500" aria-hidden="true">⌕</div>
            <h2 className="mt-4 text-sm font-semibold text-slate-900">{q || source || selectedStatus || activityFilter || awaitingFilter ? "No matching enquiries" : "No enquiries yet"}</h2>
            <p className="mt-1 text-sm text-slate-500">{q || source || selectedStatus || activityFilter || awaitingFilter ? "Try changing the search or filters." : "New customer enquiries will appear here."}</p>
            {!q && !source && !selectedStatus && <Link href="/leads/new" className="mt-4 inline-flex text-sm font-semibold text-emerald-700 hover:text-emerald-800">Add your first enquiry <span className="ml-1" aria-hidden="true">→</span></Link>}
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full min-w-[920px] text-left">
              <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3">Customer / company</th><th className="px-4 py-3">Board</th><th className="px-4 py-3">Source</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th><th className="px-5 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((lead) => {
                  const customer = lead.contact ? `${lead.contact.firstName} ${lead.contact.lastName ?? ""}`.trim() : "Unnamed contact";
                  const phone = lead.contact?.mobile || lead.contact?.phone;
                  return (
                    <tr key={lead.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-4">
                        <Link href={`/leads/${lead.id}`} className="font-semibold text-slate-900 hover:text-emerald-700">{customer}</Link>
                        <p className="mt-1 text-xs text-slate-500">{lead.company?.name ?? phone ?? lead.contact?.email ?? "Individual customer"}</p>
                      </td>
                      <td className="px-4 py-4 text-sm text-slate-600">{lead.requirements[0]?.boardType ? humanize(lead.requirements[0].boardType) : "—"}</td>
                      <td className="px-4 py-4 text-sm text-slate-600">{lead.sourceLabel || humanize(lead.sourceChannel)}</td>
                      <td className="px-4 py-4">{lead.status.code === "WON" ? <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${statusColors[lead.status.code] ?? "bg-slate-100 text-slate-700 ring-slate-500/10"}`}>{lead.status.name}</span> : <form action={updateLeadStatusAction.bind(null, lead.id)} className="flex items-center gap-1"><select aria-label={`Status for ${customer}`} name="statusCode" defaultValue={lead.status.code} className={`max-w-40 rounded-full border-0 px-2.5 py-1.5 text-xs font-semibold ring-1 ring-inset ${statusColors[lead.status.code] ?? "bg-slate-100 text-slate-700 ring-slate-500/10"}`}>{statuses.filter((status) => status.code !== "WON").map((status) => <option key={status.id} value={status.code}>{status.name}</option>)}</select><button aria-label={`Save status for ${customer}`} className="rounded-lg px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">Save</button></form>}</td>
                      <td className="px-4 py-4 text-sm text-slate-500">{formatDate(lead.createdAt)}</td>
                      <td className="px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link href={`/leads/${lead.id}`} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900">View</Link>
                          <Link href={`/leads/${lead.id}/edit`} className="rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50">Edit</Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pageCount > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4">
            <Link href={page > 1 ? pageHref(page - 1) : "#"} aria-disabled={page <= 1} className={`rounded-lg px-3 py-2 text-xs font-semibold ${page <= 1 ? "pointer-events-none text-slate-300" : "text-slate-600 hover:bg-slate-100"}`}>← Previous</Link>
            <span className="text-xs text-slate-500">Page {page} of {pageCount}</span>
            <Link href={page < pageCount ? pageHref(page + 1) : "#"} aria-disabled={page >= pageCount} className={`rounded-lg px-3 py-2 text-xs font-semibold ${page >= pageCount ? "pointer-events-none text-slate-300" : "text-slate-600 hover:bg-slate-100"}`}>Next →</Link>
          </div>
        )}
      </section>
    </div>
  );
}
