import Link from "next/link";
import { followUpVisibilityWhere, requireSalesEmployee } from "@/lib/auth";
import { humanize } from "@/lib/lead-options";
import { prisma } from "@/lib/prisma";
import { cancelFollowUpAction, completeFollowUpAction, rescheduleFollowUpAction } from "./actions";

export const dynamic = "force-dynamic";
type View = "today" | "overdue" | "upcoming" | "pending" | "completed" | "cancelled";
const views: { key: View; label: string }[] = [
  { key: "today", label: "Due today" }, { key: "overdue", label: "Overdue" }, { key: "upcoming", label: "Upcoming" },
  { key: "pending", label: "All pending" }, { key: "completed", label: "Completed" }, { key: "cancelled", label: "Cancelled" },
];
const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

function istDayBounds(now: Date) {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return { start: new Date(`${date}T00:00:00+05:30`), end: new Date(`${date}T00:00:00+05:30`).valueOf() + 86_400_000 };
}

function inputDate(date: Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date).replace(" ", "T");
}

export default async function FollowUpsPage({ searchParams }: { searchParams: Promise<{ view?: string; error?: string; saved?: string }> }) {
  const employee = await requireSalesEmployee();
  const params = await searchParams;
  const requested = views.some((v) => v.key === params.view) ? params.view as View : "today";
  const now = new Date();
  const { start, end } = istDayBounds(now);
  const visibility = followUpVisibilityWhere(employee);
  const dueFilter = requested === "today" ? { gte: start, lt: new Date(end) }
      : requested === "overdue" ? { lt: start }
      : requested === "upcoming" ? { gte: new Date(Math.max(now.getTime(), end)) }
        : undefined;
  const where = requested === "completed" || requested === "cancelled"
    ? { ...visibility, status: requested === "completed" ? "COMPLETED" as const : "CANCELLED" as const }
    : { ...visibility, status: "PENDING" as const, ...(requested === "pending" ? {} : { dueAt: dueFilter }) };
  const rows = await prisma.followUp.findMany({ where, orderBy: [{ dueAt: "asc" }], take: 200, include: { lead: { include: { contact: true, company: true, status: true } }, assignedTo: { select: { name: true } }, createdBy: { select: { name: true } } } });

  return <div className="space-y-6">
    <header>
      <p className="text-sm font-medium text-emerald-700">Customer reminders</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[30px]">Follow-ups</h1>
      <p className="mt-2 text-sm text-slate-500">Due times are shown in India Standard Time. Reminders stay in history when completed or rescheduled.</p>
    </header>
    {params.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{params.error === "date" ? "Choose a future date and time." : params.error === "closed" ? "Only pending reminders can be changed." : "That reminder could not be updated."}</p>}
    {params.saved && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Reminder {params.saved}.</p>}
    <nav aria-label="Follow-up filters" className="flex gap-2 overflow-x-auto pb-1">{views.map((view) => <Link key={view.key} href={`/follow-ups?view=${view.key}`} aria-current={requested === view.key ? "page" : undefined} className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold ${requested === view.key ? "bg-slate-900 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}>{view.label}</Link>)}</nav>
    {rows.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center"><h2 className="text-sm font-semibold text-slate-900">No {views.find((v) => v.key === requested)?.label.toLowerCase()} follow-ups</h2><p className="mt-1 text-sm text-slate-500">Reminders will appear here when scheduled.</p></div> :
      <div className="space-y-3">{rows.map((item) => {
        const overdue = item.status === "PENDING" && item.dueAt < now;
        const name = item.lead.contact ? [item.lead.contact.firstName, item.lead.contact.lastName].filter(Boolean).join(" ") : "Customer";
        return <article key={item.id} className={`rounded-2xl border bg-white p-4 shadow-sm sm:p-5 ${overdue ? "border-rose-200" : "border-slate-200/80"}`}>
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-slate-900">{item.title}</h2><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${overdue ? "bg-rose-100 text-rose-800" : item.status === "COMPLETED" ? "bg-emerald-100 text-emerald-800" : item.status === "CANCELLED" ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-800"}`}>{overdue ? "Overdue" : humanize(item.status)}</span></div>
              <p className="mt-1.5 text-sm text-slate-600"><Link className="font-medium text-emerald-700 hover:underline" href={`/leads/${item.leadId}`}>{name}</Link> · {item.lead.company?.name || item.lead.enquiryNumber} · {item.lead.status.name}</p>
              <p className={`mt-2 text-sm font-medium ${overdue ? "text-rose-700" : "text-slate-700"}`}>Due {dateFormat.format(item.dueAt)}</p>
              {item.description && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{item.description}</p>}
              <p className="mt-2 text-xs text-slate-500">Assigned to {item.assignedTo?.name ?? "Unassigned"} · Created by {item.createdBy?.name ?? "Former employee"}{item.completedAt ? ` · Completed ${dateFormat.format(item.completedAt)}` : ""}</p>
            </div>
            {item.status === "PENDING" && <div className="flex flex-wrap gap-2 xl:max-w-[560px] xl:justify-end">
              <form action={completeFollowUpAction.bind(null, item.id)}><button className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800">Complete</button></form>
              <form action={cancelFollowUpAction.bind(null, item.id)}><button className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button></form>
              <details className="basis-full rounded-xl border border-slate-200 p-3 sm:basis-auto"><summary className="cursor-pointer text-xs font-semibold text-slate-700">Reschedule</summary><form action={rescheduleFollowUpAction.bind(null, item.id)} className="mt-3 grid gap-2 sm:grid-cols-2"><label className="text-xs font-medium text-slate-600">New date and time<input className="mt-1 block h-9 w-full rounded-lg border border-slate-200 px-2 text-xs" name="dueAt" type="datetime-local" required defaultValue={inputDate(item.dueAt)} /></label><label className="text-xs font-medium text-slate-600">Reminder title<input className="mt-1 block h-9 w-full rounded-lg border border-slate-200 px-2 text-xs" name="title" defaultValue={item.title} maxLength={120} /></label><button className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white sm:col-span-2">Save new schedule</button></form></details>
            </div>}
          </div>
        </article>;
      })}</div>}
  </div>;
}
