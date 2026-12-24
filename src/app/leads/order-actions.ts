"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { assertCanAccessLead, assertCanAccessOrder, requireEmployee, requireSalesEmployee } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const money = z.coerce.number().finite().min(0).max(999999999999.99);

export async function convertLeadToOrderAction(leadId: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(leadId, employee);
  const data = z.object({ quotationId: z.string().uuid(), advance: money, dueAt: z.string().optional() }).safeParse({ quotationId: formData.get("quotationId"), advance: formData.get("advance") || 0, dueAt: formData.get("dueAt") });
  if (!data.success) redirect(`/leads/${leadId}?error=order`);
  const dueAt = data.data.dueAt ? new Date(`${data.data.dueAt}:00+05:30`) : null;
  if (dueAt && Number.isNaN(dueAt.getTime())) redirect(`/leads/${leadId}?error=order`);
  await prisma.$transaction(async (tx) => {
    const [lead, quote] = await Promise.all([
      tx.lead.findUnique({ where: { id: leadId }, include: { status: true } }),
      tx.quotation.findFirst({ where: { id: data.data.quotationId, leadId, status: { in: ["SENT", "ACCEPTED"] } } }),
    ]);
    if (!lead || !quote || quote.totalAmount === null || lead.status.code === "WON") throw new Error("Cannot convert this enquiry");
    const won = await tx.leadStatus.findUnique({ where: { code: "WON" } });
    if (!won) throw new Error("Won status not seeded");
    const order = await tx.salesOrder.create({ data: { orderNumber: `SO-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`, leadId, quotationId: quote.id, assignedToId: employee.id, stage: "DESIGN_APPROVAL", orderValue: quote.totalAmount, paymentStatus: data.data.advance > 0 ? dueAt && dueAt < new Date() ? "OVERDUE" : "ADVANCE_REQUESTED" : "NOT_REQUESTED", paymentDueAt: dueAt, customerNotes: quote.customerNotes } });
    await tx.quotation.update({ where: { id: quote.id }, data: { status: "ACCEPTED", acceptedAt: new Date() } });
    await tx.lead.update({ where: { id: leadId }, data: { statusId: won.id } });
    await tx.leadStatusHistory.create({ data: { leadId, changedById: employee.id, fromStatus: lead.status.code, toStatus: "WON", note: `Accepted quotation ${quote.quotationNumber}; order ${order.orderNumber} created.` } });
    await tx.orderStatusHistory.create({ data: { orderId: order.id, changedById: employee.id, fromStage: null, toStage: "DESIGN_APPROVAL", note: "Order created after customer accepted quotation." } });
    await tx.activity.create({ data: { leadId, actorId: employee.id, type: "ORDER_CONFIRMED", subject: "Enquiry won · production order created", body: `${quote.quotationNumber} accepted · ${order.orderNumber} created at Design Approval.` } });
    await tx.activity.create({ data: { leadId, actorId: employee.id, type: "STATUS_CHANGE", subject: "Enquiry marked won", body: `${lead.status.name} → Won` } });
    if (data.data.advance > 0) {
      await tx.paymentEvent.create({ data: { orderId: order.id, recordedById: employee.id, type: "ADVANCE_REQUESTED", amount: data.data.advance, note: "Advance requested; payment has not been received." } });
      await tx.activity.create({ data: { leadId, actorId: employee.id, type: "PAYMENT_UPDATE", subject: "Advance payment requested", body: `₹${data.data.advance.toFixed(2)} requested for ${order.orderNumber}.` } });
    }
  });
  revalidatePath("/"); revalidatePath("/leads"); revalidatePath(`/leads/${leadId}`); revalidatePath("/orders");
  redirect(`/leads/${leadId}?saved=won`);
}

export async function markLeadWonWithoutQuotationAction(leadId: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  await assertCanAccessLead(leadId, employee);
  const data = z.object({ orderValue: money.refine((value) => value > 0) }).safeParse({ orderValue: formData.get("orderValue") });
  if (!data.success) redirect(`/leads/${leadId}?error=order-value`);
  const orderId = await prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findUnique({ where: { id: leadId }, include: { status: true, orders: { select: { id: true } } } });
    if (!lead || lead.status.code === "WON" || lead.orders.length > 0) throw new Error("Enquiry cannot be converted to an order.");
    const eligibleQuote = await tx.quotation.findFirst({ where: { leadId, status: { in: ["SENT", "ACCEPTED"] } }, select: { id: true } });
    if (eligibleQuote) throw new Error("Use the accepted quotation to create this order.");
    const won = await tx.leadStatus.findUnique({ where: { code: "WON" } });
    if (!won) throw new Error("Won status not seeded.");
    const order = await tx.salesOrder.create({ data: { orderNumber: `SO-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`, leadId, assignedToId: lead.assignedToId ?? employee.id, stage: "DESIGN_APPROVAL", orderValue: data.data.orderValue } });
    await tx.lead.update({ where: { id: leadId }, data: { statusId: won.id } });
    await tx.leadStatusHistory.create({ data: { leadId, changedById: employee.id, fromStatus: lead.status.code, toStatus: "WON", note: `Sale confirmed; order ${order.orderNumber} created without a quotation.` } });
    await tx.orderStatusHistory.create({ data: { orderId: order.id, changedById: employee.id, fromStage: null, toStage: "DESIGN_APPROVAL", note: "Order created after sale was confirmed without a quotation." } });
    await tx.activity.create({ data: { leadId, actorId: employee.id, type: "ORDER_CONFIRMED", subject: "Enquiry won · order created", body: `Order ${order.orderNumber} created without a quotation.` } });
    await tx.activity.create({ data: { leadId, actorId: employee.id, type: "STATUS_CHANGE", subject: "Enquiry marked won", body: `${lead.status.name} → Won` } });
    return order.id;
  });
  revalidatePath("/"); revalidatePath("/leads"); revalidatePath(`/leads/${leadId}`); revalidatePath("/orders");
  redirect(`/orders/${orderId}`);
}

export async function updatePaymentAction(orderId: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  const data = z.object({ type: z.enum(["ADVANCE_REQUESTED", "PAYMENT_RECEIVED", "REFUND_ISSUED"]), amount: money.refine((x) => x > 0), paymentMethod: z.string().max(80).optional(), transactionReference: z.string().max(160).optional(), note: z.string().max(1000).optional(), dueAt: z.string().optional() }).safeParse({ type: formData.get("type"), amount: formData.get("amount"), paymentMethod: formData.get("paymentMethod"), transactionReference: formData.get("transactionReference"), note: formData.get("note"), dueAt: formData.get("dueAt") });
  if (!data.success) redirect("/orders?error=payment");
  const order = await prisma.salesOrder.findUnique({ where: { id: orderId }, select: { id: true, leadId: true, orderValue: true, paymentDueAt: true } });
  if (!order) redirect("/orders?error=not-found");
  await assertCanAccessLead(order.leadId, employee);
  await prisma.$transaction(async (tx) => {
    const { dueAt: rawDueAt, ...paymentData } = data.data;
    const dueAt = paymentData.type === "ADVANCE_REQUESTED" && rawDueAt ? new Date(`${rawDueAt}:00+05:30`) : null;
    if (dueAt && Number.isNaN(dueAt.getTime())) throw new Error("Invalid payment due date");
    await tx.paymentEvent.create({ data: { orderId, recordedById: employee.id, ...paymentData } });
    const events = await tx.paymentEvent.findMany({ where: { orderId }, select: { type: true, amount: true } });
    const requested = events.filter((x) => x.type === "ADVANCE_REQUESTED").reduce((n, x) => n + Number(x.amount), 0);
    const received = events.filter((x) => x.type === "PAYMENT_RECEIVED").reduce((n, x) => n + Number(x.amount), 0);
    const refunded = events.filter((x) => x.type === "REFUND_ISSUED").reduce((n, x) => n + Number(x.amount), 0);
    const balance = Number(order.orderValue) - received + refunded;
    const effectiveDueDate = dueAt ?? order.paymentDueAt;
    const overdue = Boolean(effectiveDueDate && effectiveDueDate < new Date() && balance > 0);
    const paymentStatus = refunded >= received && refunded > 0 ? "REFUNDED" as const : balance <= 0 ? "PAID" as const : overdue ? "OVERDUE" as const : received > 0 ? "PARTIALLY_PAID" as const : requested > 0 ? "ADVANCE_REQUESTED" as const : "NOT_REQUESTED" as const;
    await tx.salesOrder.update({ where: { id: orderId }, data: { paymentStatus, ...(dueAt ? { paymentDueAt: dueAt } : {}) } });
    await tx.activity.create({ data: { leadId: order.leadId, actorId: employee.id, type: "PAYMENT_UPDATE", subject: paymentData.type.replaceAll("_", " "), body: `₹${paymentData.amount.toFixed(2)} · ${paymentData.paymentMethod || "method not recorded"}${paymentData.transactionReference ? ` · Ref ${paymentData.transactionReference}` : ""}${paymentData.note ? ` · ${paymentData.note}` : ""}` } });
  });
  revalidatePath("/"); revalidatePath("/orders"); revalidatePath(`/leads/${order.leadId}`);
  redirect(`/orders/${orderId}?saved=payment`);
}

export async function updateOrderStageAction(orderId: string, formData: FormData) {
  const employee = await requireEmployee();
  const parsed = z.object({ stage: z.enum(["DESIGN_APPROVAL", "PRODUCTION", "QUALITY_CHECK", "READY_FOR_DISPATCH", "INSTALLATION", "COMPLETED", "CANCELLED"]), note: z.string().max(1000).optional() }).safeParse({ stage: formData.get("stage"), note: formData.get("note") });
  if (!parsed.success) redirect("/orders?error=stage");
  const order = await prisma.salesOrder.findUnique({ where: { id: orderId }, include: { lead: { include: { status: true } } } });
  if (!order) redirect("/orders?error=not-found");
  await assertCanAccessOrder(orderId, employee);
  if (parsed.data.stage === "PRODUCTION") {
    const paymentEvents = await prisma.paymentEvent.findMany({ where: { orderId }, select: { type: true, amount: true } });
    const advanceRequested = paymentEvents.filter((event) => event.type === "ADVANCE_REQUESTED").reduce((sum, event) => sum + Number(event.amount), 0);
    const paymentReceived = paymentEvents.filter((event) => event.type === "PAYMENT_RECEIVED").reduce((sum, event) => sum + Number(event.amount), 0);
    if (paymentReceived <= 0 || (advanceRequested > 0 && paymentReceived < advanceRequested)) redirect(`/orders/${orderId}?error=payment-required`);
  }
  if (order.stage === "COMPLETED" || order.stage === "CANCELLED") redirect(`/orders/${orderId}?error=closed`);
  const stampByStage = { DESIGN_APPROVAL: "designApprovedAt", PRODUCTION: "productionStartedAt", QUALITY_CHECK: "qualityCheckedAt", READY_FOR_DISPATCH: "readyForDispatchAt", INSTALLATION: "installationAt", COMPLETED: "completedAt", CANCELLED: null } as const;
  const field = stampByStage[parsed.data.stage];
  await prisma.$transaction(async (tx) => {
    await tx.salesOrder.update({ where: { id: orderId }, data: { stage: parsed.data.stage, ...(field ? { [field]: new Date() } : {}) } });
    await tx.orderStatusHistory.create({ data: { orderId, changedById: employee.id, fromStage: order.stage, toStage: parsed.data.stage, note: parsed.data.note || null } });
    await tx.activity.create({ data: { leadId: order.leadId, actorId: employee.id, type: "ORDER_UPDATE", subject: `Order ${humanize(parsed.data.stage)}`, body: parsed.data.note || `${humanize(order.stage)} → ${humanize(parsed.data.stage)}` } });
  });
  revalidatePath("/orders"); revalidatePath(`/orders/${orderId}`); revalidatePath(`/leads/${order.leadId}`);
  redirect(`/orders/${orderId}?saved=stage`);
}

function humanize(value: string) { return value.toLowerCase().split("_").map((x) => x[0].toUpperCase() + x.slice(1)).join(" "); }
