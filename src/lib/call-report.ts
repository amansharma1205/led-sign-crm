import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const interactionTypes = ["CALL", "INCOMING_CALL", "OUTGOING_CALL", "WHATSAPP", "EMAIL", "MEETING", "OTHER"] as const;
export const callOutcomes = ["No answer", "Call busy", "Customer asked to call later", "Customer interested", "Customer requested quotation", "Quotation discussed", "Customer agreed to proceed", "Customer requested changes", "Customer declined", "Other"] as const;

const filtersSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateString).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidDateString).optional(),
  employee: z.string().uuid().optional(),
  type: z.enum(["ALL", ...interactionTypes]).optional().default("ALL"),
  outcome: z.enum(["ALL", ...callOutcomes, "Not recorded"]).optional().default("ALL"),
  status: z.string().max(60).optional().default("ALL"),
  q: z.string().max(160).optional().default(""),
});

function isValidDateString(value: string) {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export type CallReportFilters = z.infer<typeof filtersSchema> & { from: string; to: string };

export function getDefaultReportDates(now = new Date()) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return { from: today, to: today };
}

export function parseReportFilters(input: URLSearchParams | Record<string, string | string[] | undefined>): CallReportFilters {
  const raw: Record<string, string | undefined> = {};
  for (const key of ["from", "to", "employee", "type", "outcome", "status", "q"]) {
    const value = input instanceof URLSearchParams ? input.get(key) : input[key];
    raw[key] = Array.isArray(value) ? value[0] : value ?? undefined;
  }
  const defaults = getDefaultReportDates();
  const parsed = filtersSchema.safeParse(raw);
  const filters = parsed.success ? parsed.data : filtersSchema.parse({});
  return { ...filters, from: filters.from ?? defaults.from, to: filters.to ?? defaults.to };
}

export function reportBounds(filters: CallReportFilters) {
  const start = new Date(`${filters.from}T00:00:00+05:30`);
  const until = new Date(`${filters.to}T00:00:00+05:30`).getTime() + 86_400_000;
  return { start, until: new Date(until) };
}

function activityWhere(filters: CallReportFilters): Prisma.ActivityWhereInput {
  const { start, until } = reportBounds(filters);
  const types = filters.type === "ALL" ? [...interactionTypes] : [filters.type];
  const where: Prisma.ActivityWhereInput = { type: { in: types }, occurredAt: { gte: start, lt: until } };
  if (filters.employee) where.actorId = filters.employee;
  if (filters.status !== "ALL") where.lead = { status: { is: { code: filters.status } } };
  const query = filters.q.trim();
  if (query) {
    where.lead = {
      ...(filters.status !== "ALL" ? { status: { is: { code: filters.status } } } : {}),
      OR: [
        { enquiryNumber: { contains: query, mode: "insensitive" } },
        { contact: { is: { OR: [
          { firstName: { contains: query, mode: "insensitive" } },
          { lastName: { contains: query, mode: "insensitive" } },
          { mobile: { contains: query } },
          { phone: { contains: query } },
          { email: { contains: query, mode: "insensitive" } },
        ] } } },
        { company: { is: { name: { contains: query, mode: "insensitive" } } } },
      ],
    };
  }
  return where;
}

export async function loadCallReport(filters: CallReportFilters) {
  const activities = await prisma.activity.findMany({
    where: activityWhere(filters),
    orderBy: { occurredAt: "desc" },
    include: {
      actor: { select: { id: true, name: true, email: true } },
      lead: { include: { contact: true, company: true, status: true } },
    },
  });
  const filtered = filters.outcome === "ALL"
    ? activities
    : activities.filter((activity) => {
        const metadata = activity.metadata;
        const outcome = metadata && typeof metadata === "object" && !Array.isArray(metadata) && "outcome" in metadata && typeof metadata.outcome === "string" ? metadata.outcome : "Not recorded";
        return outcome === filters.outcome;
      });
  const byOutcome = new Map<string, number>();
  const byEmployee = new Map<string, { name: string; email: string; total: number; noAnswer: number; busy: number; interested: number; other: number }>();
  for (const activity of filtered) {
    const metadata = activity.metadata;
    const outcome = metadata && typeof metadata === "object" && !Array.isArray(metadata) && "outcome" in metadata && typeof metadata.outcome === "string" ? metadata.outcome : "Not recorded";
    byOutcome.set(outcome, (byOutcome.get(outcome) ?? 0) + 1);
    const key = activity.actor?.id ?? "unassigned";
    const stats = byEmployee.get(key) ?? { name: activity.actor?.name ?? "Former employee / unknown", email: activity.actor?.email ?? "", total: 0, noAnswer: 0, busy: 0, interested: 0, other: 0 };
    stats.total++;
    if (outcome === "No answer") stats.noAnswer++;
    else if (outcome === "Call busy") stats.busy++;
    else if (outcome === "Customer interested") stats.interested++;
    else stats.other++;
    byEmployee.set(key, stats);
  }
  const callCount = filtered.filter((activity) => ["CALL", "INCOMING_CALL", "OUTGOING_CALL"].includes(activity.type)).length;
  return {
    activities: filtered,
    callCount,
    incomingCalls: filtered.filter((activity) => activity.type === "INCOMING_CALL").length,
    outgoingCalls: filtered.filter((activity) => ["OUTGOING_CALL", "CALL"].includes(activity.type)).length,
    noAnswer: byOutcome.get("No answer") ?? 0,
    byOutcome: [...byOutcome.entries()].sort((a, b) => b[1] - a[1]),
    byEmployee: [...byEmployee.values()].sort((a, b) => b.total - a.total),
  };
}

export function getActivityOutcome(metadata: Prisma.JsonValue | null) {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata) && "outcome" in metadata && typeof metadata.outcome === "string") return metadata.outcome;
  return "Not recorded";
}

export function displayInteractionType(type: string) {
  return type.toLowerCase().split("_").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
}
