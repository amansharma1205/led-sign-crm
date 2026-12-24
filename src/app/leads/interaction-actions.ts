"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertCanAccessLead, canManageAllEmployees, requireSalesEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const statusCodeSchema = z.enum(["NEW", "CONTACTED", "REQUIREMENT_RECEIVED", "SITE_SURVEY", "QUOTATION_SENT", "NEGOTIATION", "LOST"]);

const interactionSchema = z.object({
  type: z.enum(["INCOMING_CALL", "OUTGOING_CALL", "WHATSAPP", "EMAIL", "MEETING", "OTHER"]),
  occurredAt: z.string().min(1),
  outcome: z.string().max(80).optional(),
  notes: z.string().max(5000).optional(),
  statusCode: statusCodeSchema.optional(),
  followUpAt: z.string().optional(),
  followUpTitle: z.string().max(120).optional(),
  followUpDescription: z.string().max(2000).optional(),
  assignedToId: z.string().uuid().optional().or(z.literal("")),
});

function localDateTimeToDate(value: string) {
  // datetime-local values are interpreted as India Standard Time for this business.
  return new Date(`${value}:00+05:30`);
}

export async function logInteractionAction(leadId: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(leadId, employee);
  const parsed = interactionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect(`/leads/${leadId}?error=interaction`);
  const input = parsed.data;
  const occurredAt = localDateTimeToDate(input.occurredAt);
  const followUpAt = input.followUpAt ? localDateTimeToDate(input.followUpAt) : null;
  if (Number.isNaN(occurredAt.getTime()) || (followUpAt && Number.isNaN(followUpAt.getTime()))) redirect(`/leads/${leadId}?error=date`);
  if (followUpAt && followUpAt <= new Date()) redirect(`/leads/${leadId}?error=followup-past`);

  const assignedToId = input.assignedToId || employee.id;
  if (!canManageAllEmployees(employee) && assignedToId !== employee.id) redirect(`/leads/${leadId}?error=assignee`);
  const assignee = await prisma.user.findFirst({ where: { id: assignedToId, isActive: true, role: { not: "PRODUCTION" } }, select: { id: true } });
  if (!assignee) redirect(`/leads/${leadId}?error=assignee`);

  await prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findUnique({ where: { id: leadId }, include: { status: true } });
    if (!lead) throw new Error("Enquiry not found");
    const status = input.statusCode ? await tx.leadStatus.findUnique({ where: { code: input.statusCode } }) : null;
    if (input.statusCode && (!status || status.code === "WON" || (lead.status.code === "WON" && status.code !== "WON"))) throw new Error("Invalid enquiry status");

    await tx.activity.create({
      data: {
        leadId, actorId: employee.id, type: input.type, occurredAt,
        subject: input.outcome ? `${input.type.replaceAll("_", " ")} · ${input.outcome}` : input.type.replaceAll("_", " "),
        body: input.notes || null,
        metadata: input.outcome ? { outcome: input.outcome } : undefined,
      },
    });
    if (["INCOMING_CALL", "OUTGOING_CALL", "CALL"].includes(input.type)) await tx.lead.update({ where: { id: leadId }, data: { lastContactedAt: occurredAt } });

    if (status && lead.statusId !== status.id) {
      await tx.lead.update({ where: { id: leadId }, data: { statusId: status.id } });
      await tx.leadStatusHistory.create({ data: { leadId, changedById: employee.id, fromStatus: lead.status.code, toStatus: status.code, note: input.notes || input.outcome || null } });
      await tx.activity.create({ data: { leadId, actorId: employee.id, type: "STATUS_CHANGE", occurredAt, subject: "Enquiry status updated", body: `${lead.status.name} → ${status.name}${input.notes ? ` · ${input.notes}` : ""}` } });
    }

    if (followUpAt) {
      const title = input.followUpTitle?.trim() || "Follow up with customer";
      const followUp = await tx.followUp.create({ data: { leadId, assignedToId, createdById: employee.id, title, description: input.followUpDescription?.trim() || null, dueAt: followUpAt } });
      await tx.activity.create({ data: { leadId, actorId: employee.id, type: "FOLLOW_UP_SCHEDULED", subject: "Follow-up scheduled", body: `${title} · ${followUpAt.toISOString()}`, metadata: { followUpId: followUp.id } } });
    }
  });
  revalidatePath("/"); revalidatePath("/leads"); revalidatePath("/follow-ups"); revalidatePath(`/leads/${leadId}`);
  redirect(`/leads/${leadId}?saved=interaction`);
}

export async function updateLeadStatusAction(leadId: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(leadId, employee);
  const data = z.object({ statusCode: statusCodeSchema, note: z.string().max(1000).optional() }).safeParse({ statusCode: formData.get("statusCode"), note: formData.get("note") });
  if (!data.success) redirect(`/leads/${leadId}?error=status`);
  await prisma.$transaction(async (tx) => {
    const [lead, next] = await Promise.all([tx.lead.findUnique({ where: { id: leadId }, include: { status: true } }), tx.leadStatus.findUnique({ where: { code: data.data.statusCode } })]);
    if (!lead || !next || lead.status.code === "WON") throw new Error("Invalid status");
    if (lead.statusId === next.id) return;
    await tx.lead.update({ where: { id: leadId }, data: { statusId: next.id } });
    await tx.leadStatusHistory.create({ data: { leadId, changedById: employee.id, fromStatus: lead.status.code, toStatus: next.code, note: data.data.note || null } });
    await tx.activity.create({ data: { leadId, actorId: employee.id, type: "STATUS_CHANGE", subject: "Enquiry status updated", body: `${lead.status.name} → ${next.name}${data.data.note ? ` · ${data.data.note}` : ""}` } });
  });
  revalidatePath("/"); revalidatePath("/leads"); revalidatePath(`/leads/${leadId}`);
  redirect(`/leads/${leadId}?saved=status`);
}

export async function claimLeadAction(leadId: string) {
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(leadId, employee);
  const result = await prisma.lead.updateMany({
    where: { id: leadId, assignedToId: null, archivedAt: null },
    data: { assignedToId: employee.id },
  });
  revalidatePath("/");
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  redirect(`/leads/${leadId}?saved=${result.count ? "claimed" : "claim-taken"}`);
}

export async function assignLeadAction(leadId: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  if (!canManageAllEmployees(employee)) redirect(`/leads/${leadId}`);
  await assertCanAccessLead(leadId, employee);
  const parsed = z.object({ assignedToId: z.string().uuid().or(z.literal("")) }).safeParse({ assignedToId: formData.get("assignedToId") });
  if (!parsed.success) redirect(`/leads/${leadId}?error=assignee`);
  if (parsed.data.assignedToId) {
    const assignee = await prisma.user.findFirst({ where: { id: parsed.data.assignedToId, isActive: true, role: { not: "PRODUCTION" } }, select: { id: true } });
    if (!assignee) redirect(`/leads/${leadId}?error=assignee`);
  }
  await prisma.lead.update({ where: { id: leadId }, data: { assignedToId: parsed.data.assignedToId || null } });
  revalidatePath("/");
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  redirect(`/leads/${leadId}?saved=assignment`);
}
