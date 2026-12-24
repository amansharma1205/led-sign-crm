"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { leadInputSchema } from "@/lib/lead-validation";
import type { LeadFormState } from "@/lib/lead-form-state";
import { assertCanAccessLead, requireSalesEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function toFieldErrors(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "form");
    if (!fieldErrors[field]) fieldErrors[field] = issue.message;
  }
  return fieldErrors;
}

function getFormValues(formData: FormData) {
  return Object.fromEntries(formData.entries());
}

function splitName(name: string) {
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") || null };
}

function getFollowUpDate(value: string) {
  if (!value) return undefined;
  // The business operates in India; date-only follow-ups are scheduled for 9:00 AM IST.
  return new Date(`${value}T09:00:00+05:30`);
}

function logActionFailure(action: string, error: unknown) {
  const details = {
    errorType: error instanceof Error ? error.name : "UnknownError",
    code: typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined,
  };
  console.error(`[crm] ${action} failed`, details);
}

async function findOrCreateCompany(tx: Prisma.TransactionClient, name: string) {
  if (!name) return null;
  const existing = await tx.company.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  if (existing) return existing;
  return tx.company.create({ data: { name } });
}

export async function createLeadAction(_previousState: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const employee = await requireSalesEmployee();
  const parsed = leadInputSchema.safeParse(getFormValues(formData));
  if (!parsed.success) {
    return { message: "Check the highlighted fields and try again.", fieldErrors: toFieldErrors(parsed.error) };
  }

  let leadId: string;
  try {
    leadId = await prisma.$transaction(async (tx) => {
      const status = await tx.leadStatus.findUnique({ where: { code: "NEW" } });
      if (!status) throw new Error("New lead status is missing.");

      const company = await findOrCreateCompany(tx, parsed.data.companyName);
      const name = splitName(parsed.data.customerName);
      const contact = await tx.contact.create({
        data: {
          ...name,
          companyId: company?.id,
          mobile: parsed.data.phone || null,
          email: parsed.data.email || null,
        },
      });
      const boardTypeLabel = (parsed.data.boardType ?? "SIGN_BOARD").replaceAll("_", " ").toLowerCase();
      const lead = await tx.lead.create({
        data: {
          enquiryNumber: `ENQ-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`,
          title: `${boardTypeLabel} enquiry`,
          contactId: contact.id,
          companyId: company?.id,
          statusId: status.id,
          assignedToId: employee.id,
          createdById: employee.id,
          sourceChannel: "MANUAL",
          sourceLabel: parsed.data.sourceLabel,
          estimatedValue: parsed.data.estimatedValue,
          currency: "INR",
          customerNotes: parsed.data.customerRequirements,
          isTestData: false,
          requirements: {
            create: {
              boardType: parsed.data.boardType,
              width: parsed.data.width,
              height: parsed.data.height,
              dimensionUnit: parsed.data.width ? parsed.data.dimensionUnit : null,
              installationEnvironment: parsed.data.installationEnvironment,
              materialRequirements: parsed.data.materialRequirements || null,
              lightingRequirements: parsed.data.lightingRequirements || null,
              quantity: parsed.data.quantity,
              installationAddress: parsed.data.installationAddress,
              customerRequirements: parsed.data.customerRequirements,
            },
          },
        },
        select: { id: true, enquiryNumber: true },
      });

      await tx.activity.create({
        data: {
          leadId: lead.id,
          actorId: employee.id,
          type: "NOTE",
          subject: "Enquiry created",
          body: "New customer enquiry added through manual entry.",
        },
      });

      const dueAt = getFollowUpDate(parsed.data.followUpDate);
      if (dueAt) {
        const reminder = await tx.followUp.create({ data: { leadId: lead.id, title: "Follow up with customer", dueAt, assignedToId: employee.id, createdById: employee.id } });
        await tx.activity.create({ data: { leadId: lead.id, actorId: employee.id, type: "FOLLOW_UP_SCHEDULED", subject: "Follow-up scheduled", body: `Follow up with customer · ${dueAt.toISOString()}`, metadata: { followUpId: reminder.id } } });
      }

      return lead.id;
    });

  } catch (error) {
    logActionFailure("create enquiry", error);
    return { message: "We couldn’t save this enquiry. Please try again." };
  }

  revalidatePath("/");
  revalidatePath("/leads");
  redirect(`/leads/${leadId}`);
}

export async function updateLeadAction(leadId: string, _previousState: LeadFormState, formData: FormData): Promise<LeadFormState> {
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(leadId, employee);
  const parsed = leadInputSchema.safeParse(getFormValues(formData));
  if (!parsed.success) {
    return { message: "Check the highlighted fields and try again.", fieldErrors: toFieldErrors(parsed.error) };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.lead.findUnique({
        where: { id: leadId },
        include: { contact: true, company: true, status: true, requirements: { orderBy: { createdAt: "asc" }, take: 1 } },
      });
      if (!current) throw new Error("Lead not found.");
      if (current.status.code === "WON" && parsed.data.statusCode !== "WON") throw new Error("Won enquiries cannot be reopened from the edit form.");
      const nextStatus = await tx.leadStatus.findUnique({ where: { code: parsed.data.statusCode ?? current.status.code } });
      if (!nextStatus) throw new Error("Lead status not found.");
      const company = await findOrCreateCompany(tx, parsed.data.companyName);
      const name = splitName(parsed.data.customerName);
      const contact = current.contact
        ? await tx.contact.update({
            where: { id: current.contact.id },
            data: { ...name, companyId: company?.id, mobile: parsed.data.phone || null, email: parsed.data.email || null },
          })
        : await tx.contact.create({
            data: { ...name, companyId: company?.id, mobile: parsed.data.phone || null, email: parsed.data.email || null },
          });

      await tx.lead.update({
        where: { id: leadId },
        data: {
          contactId: contact.id,
          companyId: company?.id,
          statusId: nextStatus.id,
          sourceLabel: parsed.data.sourceLabel,
          estimatedValue: parsed.data.estimatedValue,
          customerNotes: parsed.data.customerRequirements,
          requirements: current.requirements[0]
            ? {
                update: {
                  where: { id: current.requirements[0].id },
                  data: {
                    boardType: parsed.data.boardType,
                    width: parsed.data.width,
                    height: parsed.data.height,
                    dimensionUnit: parsed.data.width ? parsed.data.dimensionUnit : null,
                    installationEnvironment: parsed.data.installationEnvironment,
                    materialRequirements: parsed.data.materialRequirements || null,
                    lightingRequirements: parsed.data.lightingRequirements || null,
                    quantity: parsed.data.quantity,
                    installationAddress: parsed.data.installationAddress,
                    customerRequirements: parsed.data.customerRequirements,
                  },
                },
              }
            : {
                create: {
                  boardType: parsed.data.boardType,
                  width: parsed.data.width,
                  height: parsed.data.height,
                  dimensionUnit: parsed.data.width ? parsed.data.dimensionUnit : null,
                  installationEnvironment: parsed.data.installationEnvironment,
                  materialRequirements: parsed.data.materialRequirements || null,
                  lightingRequirements: parsed.data.lightingRequirements || null,
                  quantity: parsed.data.quantity,
                  installationAddress: parsed.data.installationAddress,
                  customerRequirements: parsed.data.customerRequirements,
                },
              },
        },
      });

      if (current.statusId !== nextStatus.id && nextStatus.code === "WON") throw new Error("Use the Mark Won action to create the linked order.");
      if (current.statusId !== nextStatus.id) {
        await tx.leadStatusHistory.create({
          data: { leadId, changedById: employee.id, fromStatus: current.status.code, toStatus: nextStatus.code, note: "Updated from enquiry form." },
        });
        await tx.activity.create({
          data: { leadId, actorId: employee.id, type: "STATUS_CHANGE", subject: "Lead status updated", body: `${current.status.name} → ${nextStatus.name}` },
        });
      }

      const dueAt = getFollowUpDate(parsed.data.followUpDate);
      if (dueAt) {
        const reminder = await tx.followUp.create({ data: { leadId, title: "Follow up with customer", dueAt, assignedToId: employee.id, createdById: employee.id } });
        await tx.activity.create({ data: { leadId, actorId: employee.id, type: "FOLLOW_UP_SCHEDULED", subject: "Follow-up scheduled", body: `Follow up with customer · ${dueAt.toISOString()}`, metadata: { followUpId: reminder.id } } });
      }
    });

  } catch (error) {
    logActionFailure("update enquiry", error);
    return { message: "We couldn’t update this enquiry. Please try again." };
  }

  revalidatePath("/");
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  redirect(`/leads/${leadId}`);
}
