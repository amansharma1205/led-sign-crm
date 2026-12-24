import { requireEmployee } from "@/lib/auth";
import { displayInteractionType, getActivityOutcome, loadCallReport, parseReportFilters } from "@/lib/call-report";
import { humanize } from "@/lib/lead-options";

function csvCell(value: string) {
  const safe = /^[\s]*[=+@\-]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: Request) {
  const employee = await requireEmployee();
  if (employee.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const filters = parseReportFilters(new URL(request.url).searchParams);
  const report = await loadCallReport(filters);
  const header = ["Date and time (IST)", "Employee", "Employee email", "Customer", "Company", "Phone", "Email", "Enquiry number", "Interaction type", "Call outcome", "Current enquiry status", "Notes"];
  const lines = [header, ...report.activities.map((activity) => [
    new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(activity.occurredAt),
    activity.actor?.name ?? "Former employee / unknown",
    activity.actor?.email ?? "",
    activity.lead.contact ? [activity.lead.contact.firstName, activity.lead.contact.lastName].filter(Boolean).join(" ") : "Unnamed customer",
    activity.lead.company?.name ?? "",
    activity.lead.contact?.mobile ?? activity.lead.contact?.phone ?? "",
    activity.lead.contact?.email ?? "",
    activity.lead.enquiryNumber,
    displayInteractionType(activity.type),
    getActivityOutcome(activity.metadata),
    humanize(activity.lead.status.name),
    activity.body ?? activity.subject ?? "",
  ])].map((row) => row.map((cell) => csvCell(String(cell))).join(","));
  const filename = `call-report-${filters.from}-to-${filters.to}.csv`;
  return new Response(`\uFEFF${lines.join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
