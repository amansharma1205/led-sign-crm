"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertCanAccessLead, canManageAllEmployees, requireSalesEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function getAuthorizedFollowUp(id: string) {
  const employee = await requireSalesEmployee();
  const followUp = await prisma.followUp.findUnique({ where: { id }, include: { lead: true } });
  if (!followUp) redirect("/follow-ups?error=not-found");
  await assertCanAccessLead(followUp.leadId, employee);
  if (!canManageAllEmployees(employee) && followUp.assignedToId !== employee.id && followUp.createdById !== employee.id) redirect("/follow-ups?error=not-found");
  return { employee, followUp };
}

export async function completeFollowUpAction(id: string) {
  const { employee, followUp } = await getAuthorizedFollowUp(id);
  if (followUp.status !== "PENDING") redirect("/follow-ups?error=closed");
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.followUp.update({ where: { id }, data: { status: "COMPLETED", completedAt: now } });
    await tx.activity.create({ data: { leadId: followUp.leadId, actorId: employee.id, type: "FOLLOW_UP_COMPLETED", subject: "Follow-up completed", body: followUp.title, metadata: { followUpId: id } } });
  });
  refresh(followUp.leadId);
  redirect("/follow-ups?view=completed&saved=completed");
}

export async function cancelFollowUpAction(id: string) {
  const { employee, followUp } = await getAuthorizedFollowUp(id);
  if (followUp.status !== "PENDING") redirect("/follow-ups?error=closed");
  await prisma.$transaction(async (tx) => {
    await tx.followUp.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    await tx.activity.create({ data: { leadId: followUp.leadId, actorId: employee.id, type: "FOLLOW_UP_CANCELLED", subject: "Follow-up cancelled", body: followUp.title, metadata: { followUpId: id } } });
  });
  refresh(followUp.leadId);
  redirect("/follow-ups?view=cancelled&saved=cancelled");
}

export async function rescheduleFollowUpAction(id: string, formData: FormData) {
  const { employee, followUp } = await getAuthorizedFollowUp(id);
  if (followUp.status !== "PENDING") redirect("/follow-ups?error=closed");
  const parsed = z.object({ dueAt: z.string().min(1), title: z.string().max(120).optional(), description: z.string().max(2000).optional() }).safeParse({ dueAt: formData.get("dueAt"), title: formData.get("title"), description: formData.get("description") });
  if (!parsed.success) redirect("/follow-ups?error=invalid");
  const dueAt = new Date(`${parsed.data.dueAt}:00+05:30`);
  if (Number.isNaN(dueAt.getTime()) || dueAt <= new Date()) redirect("/follow-ups?error=date");
  await prisma.$transaction(async (tx) => {
    await tx.followUp.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    const next = await tx.followUp.create({ data: { leadId: followUp.leadId, assignedToId: followUp.assignedToId, createdById: employee.id, rescheduledFromId: id, title: parsed.data.title?.trim() || followUp.title, description: parsed.data.description?.trim() || followUp.description, dueAt } });
    await tx.activity.create({ data: { leadId: followUp.leadId, actorId: employee.id, type: "FOLLOW_UP_RESCHEDULED", subject: "Follow-up rescheduled", body: `${followUp.title} · ${followUp.dueAt.toISOString()} → ${dueAt.toISOString()}`, metadata: { previousFollowUpId: id, nextFollowUpId: next.id } } });
  });
  refresh(followUp.leadId);
  redirect("/follow-ups?view=upcoming&saved=rescheduled");
}

function refresh(leadId: string) {
  revalidatePath("/"); revalidatePath("/follow-ups"); revalidatePath(`/leads/${leadId}`);
}
