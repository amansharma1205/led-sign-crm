"use server";

import { Prisma } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { assertCanAccessLead, requireSalesEmployee } from "@/lib/auth";
import { calculateQuotation, getQuotationFormValues, quotationInputSchema } from "@/lib/quotation-validation";
import { prisma } from "@/lib/prisma";
import { newPublicQuotationToken, nextQuotationNumber } from "@/lib/quotation-sequence";

function asDecimal(value: number) { return new Prisma.Decimal(value.toFixed(2)); }

function itemData(input: ReturnType<typeof quotationInputSchema.parse>, calculated: ReturnType<typeof calculateQuotation>) {
  const lines = [
    { category: "MATERIAL" as const, description: "LED cabinet / display", quantity: input.cabinetQuantity ?? 1, unitCost: input.productUnitPrice, lineTotal: calculated.productAmount },
    { category: "LED_COMPONENT" as const, description: "Controller", quantity: 1, unitCost: input.controllerAmount, lineTotal: input.controllerAmount },
    { category: "INSTALLATION" as const, description: "Installation", quantity: 1, unitCost: input.installationAmount, lineTotal: input.installationAmount },
    { category: "TRANSPORTATION" as const, description: "Transportation", quantity: 1, unitCost: input.transportationAmount, lineTotal: input.transportationAmount },
    { category: "OTHER" as const, description: "Additional charges", quantity: 1, unitCost: input.additionalAmount, lineTotal: input.additionalAmount },
  ];
  return lines.filter((line) => line.lineTotal > 0).map((line, sortOrder) => ({
    category: line.category,
    description: line.description,
    quantity: new Prisma.Decimal(line.quantity),
    unitCost: asDecimal(line.unitCost),
    lineTotal: asDecimal(line.lineTotal),
    sortOrder,
  }));
}

function quotationData(input: ReturnType<typeof quotationInputSchema.parse>, calculated: ReturnType<typeof calculateQuotation>) {
  const screenArea = input.screenWidth !== null && input.screenHeight !== null ? new Prisma.Decimal((input.screenWidth * input.screenHeight).toFixed(3)) : null;
  return {
    leadId: input.leadId, customerName: input.customerName, companyName: input.companyName, customerPhone: input.customerPhone,
    customerEmail: input.customerEmail, billingAddress: input.billingAddress, installationLocation: input.installationLocation,
    screenType: input.screenType, environment: input.environment as "INDOOR" | "OUTDOOR" | null, pixelPitch: input.pixelPitch,
    screenDimensionUnit: input.screenDimensionUnit,
    screenWidth: input.screenWidth === null ? null : new Prisma.Decimal(input.screenWidth),
    screenHeight: input.screenHeight === null ? null : new Prisma.Decimal(input.screenHeight), screenArea,
    cabinetQuantity: input.cabinetQuantity, cabinetDimensions: input.cabinetDimensions, refreshRate: input.refreshRate,
    controllerDetails: input.controllerDetails, projectDescription: input.projectDescription,
    paymentTerms: input.paymentTerms, warranty: input.warranty,
    productAmount: asDecimal(calculated.productAmount), controllerAmount: asDecimal(input.controllerAmount),
    installationAmount: asDecimal(input.installationAmount), transportationAmount: asDecimal(input.transportationAmount),
    additionalAmount: asDecimal(input.additionalAmount), discountAmount: asDecimal(input.discountAmount),
    taxableAmount: asDecimal(calculated.taxableAmount), subtotal: asDecimal(calculated.subtotal),
    taxRate: new Prisma.Decimal(input.taxRate.toFixed(3)), taxAmount: asDecimal(calculated.taxAmount), totalAmount: asDecimal(calculated.totalAmount),
    validUntil: input.validUntil ? new Date(`${input.validUntil}T00:00:00.000Z`) : null, customerNotes: input.customerNotes, pendingFields: [],
  };
}

function parseInput(formData: FormData) {
  const parsed = quotationInputSchema.safeParse(getQuotationFormValues(formData));
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Check the quotation details.");
  return { input: parsed.data, calculated: calculateQuotation(parsed.data) };
}

export async function createQuotationAction(formData: FormData) {
  const employee = await requireSalesEmployee();
  const { input, calculated } = parseInput(formData);
  await assertCanAccessLead(input.leadId, employee);
  const quote = await prisma.$transaction(async (tx) => {
    const [latest] = await tx.quotation.findMany({ where: { leadId: input.leadId }, orderBy: { version: "desc" }, take: 1, select: { version: true } });
    const quotationNumber = await nextQuotationNumber(tx);
    return tx.quotation.create({ data: {
      ...quotationData(input, calculated), quotationNumber, publicAccessToken: newPublicQuotationToken(), version: (latest?.version ?? 0) + 1, createdById: employee.id,
      items: { create: itemData(input, calculated) },
    }, select: { id: true } });
  });
  revalidatePath("/quotations");
  revalidatePath(`/leads/${input.leadId}`);
  redirect(`/quotations/${quote.id}`);
}

export async function updateQuotationAction(id: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  const current = await prisma.quotation.findUnique({ where: { id }, select: { id: true, leadId: true } });
  if (!current) notFound();
  await assertCanAccessLead(current.leadId, employee);
  const { input, calculated } = parseInput(formData);
  if (input.leadId !== current.leadId) throw new Error("A quotation cannot be moved to another lead.");
  await prisma.$transaction(async (tx) => {
    const prior = await tx.quotation.findUnique({ where: { id }, include: { items: { orderBy: { sortOrder: "asc" } } } });
    if (!prior) notFound();
    const revision = await tx.quotationRevision.count({ where: { quotationId: id } }) + 1;
    await tx.quotationRevision.create({ data: { quotationId: id, revision, changedById: employee.id, snapshot: JSON.parse(JSON.stringify(prior)) as Prisma.InputJsonValue } });
    await tx.quotation.update({ where: { id }, data: { ...quotationData(input, calculated), items: { deleteMany: {}, create: itemData(input, calculated) } } });
  });
  revalidatePath("/quotations");
  revalidatePath(`/quotations/${id}`);
  revalidatePath(`/leads/${current.leadId}`);
  redirect(`/quotations/${id}`);
}

export async function duplicateQuotationAction(id: string, formData: FormData) {
  void formData;
  const employee = await requireSalesEmployee();
  const source = await prisma.quotation.findUnique({ where: { id }, include: { items: { orderBy: { sortOrder: "asc" } } } });
  if (!source) notFound();
  await assertCanAccessLead(source.leadId, employee);
  const copy = await prisma.$transaction(async (tx) => {
    const [latest] = await tx.quotation.findMany({ where: { leadId: source.leadId }, orderBy: { version: "desc" }, take: 1, select: { version: true } });
    const quotationNumber = await nextQuotationNumber(tx);
    return tx.quotation.create({ data: {
      quotationNumber, publicAccessToken: newPublicQuotationToken(), leadId: source.leadId, createdById: employee.id, version: (latest?.version ?? 0) + 1,
      currency: source.currency, customerName: source.customerName, companyName: source.companyName, customerPhone: source.customerPhone,
      customerEmail: source.customerEmail, billingAddress: source.billingAddress, installationLocation: source.installationLocation,
      screenType: source.screenType, environment: source.environment, pixelPitch: source.pixelPitch, screenWidth: source.screenWidth,
      screenDimensionUnit: source.screenDimensionUnit,
      screenHeight: source.screenHeight, screenArea: source.screenArea, cabinetQuantity: source.cabinetQuantity,
      cabinetDimensions: source.cabinetDimensions, refreshRate: source.refreshRate, controllerDetails: source.controllerDetails,
      projectDescription: source.projectDescription, paymentTerms: source.paymentTerms, warranty: source.warranty,
      pendingFields: source.pendingFields, productAmount: source.productAmount, controllerAmount: source.controllerAmount,
      installationAmount: source.installationAmount, transportationAmount: source.transportationAmount, additionalAmount: source.additionalAmount,
      discountAmount: source.discountAmount, taxableAmount: source.taxableAmount, subtotal: source.subtotal, taxRate: source.taxRate,
      taxAmount: source.taxAmount, totalAmount: source.totalAmount, validUntil: source.validUntil, customerNotes: source.customerNotes,
      items: { create: source.items.map(({ category, description, quantity, unitCost, lineTotal, sortOrder }) => ({ category, description, quantity, unitCost, lineTotal, sortOrder })) },
    }, select: { id: true } });
  });
  revalidatePath("/quotations");
  redirect(`/quotations/${copy.id}`);
}

const statusSchema = z.enum(["DRAFT", "SENT", "VIEWED", "ACCEPTED", "REJECTED", "EXPIRED"]);
export async function updateQuotationStatusAction(id: string, formData: FormData) {
  const employee = await requireSalesEmployee();
  const quote = await prisma.quotation.findUnique({ where: { id }, select: { leadId: true, pendingFields: true, totalAmount: true } });
  if (!quote) notFound();
  await assertCanAccessLead(quote.leadId, employee);
  const status = statusSchema.parse(formData.get("status"));
  if ((status === "SENT" || status === "ACCEPTED") && (quote.pendingFields.length > 0 || quote.totalAmount === null)) {
    redirect(`/quotations/${id}?error=incomplete`);
  }
  const now = new Date();
  await prisma.quotation.update({ where: { id }, data: {
    status,
    ...(status === "SENT" ? { sentAt: now } : {}), ...(status === "VIEWED" ? { viewedAt: now } : {}),
    ...(status === "ACCEPTED" ? { acceptedAt: now } : {}), ...(status === "REJECTED" ? { rejectedAt: now } : {}),
  } });
  revalidatePath("/quotations"); revalidatePath(`/quotations/${id}`); revalidatePath(`/leads/${quote.leadId}`);
}

export async function enableQuotationPublicAccessAction(id: string, formData: FormData) {
  void formData;
  const employee = await requireSalesEmployee();
  const quote = await prisma.quotation.findUnique({ where: { id }, select: { leadId: true } });
  if (!quote) notFound();
  await assertCanAccessLead(quote.leadId, employee);
  await prisma.quotation.update({ where: { id }, data: { publicAccessToken: newPublicQuotationToken(), publicAccessRevokedAt: null } });
  revalidatePath(`/quotations/${id}`);
}

export async function revokeQuotationPublicAccessAction(id: string, formData: FormData) {
  void formData;
  const employee = await requireSalesEmployee();
  const quote = await prisma.quotation.findUnique({ where: { id }, select: { leadId: true } });
  if (!quote) notFound();
  await assertCanAccessLead(quote.leadId, employee);
  await prisma.quotation.update({ where: { id }, data: { publicAccessRevokedAt: new Date() } });
  revalidatePath(`/quotations/${id}`);
}
