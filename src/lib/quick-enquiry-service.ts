import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type { QuickExtraction } from "@/lib/quick-enquiry-schema";
import type { CustomerMatch } from "@/lib/quick-enquiry-phone";
import { normalizeCustomerPhone } from "@/lib/quick-enquiry-phone";
import { newPublicQuotationToken, nextQuotationNumber } from "@/lib/quotation-sequence";
import { calculateQuickEnquiryDraft } from "@/lib/quick-enquiry-schema";

export async function findHistoricalQuotationReferences(db: Pick<Prisma.TransactionClient, "quotation">, extraction: QuickExtraction) {
  if (!extraction.pixelPitch || !extraction.environment) return [];
  const matches = await db.quotation.findMany({
    where: { pixelPitch: { equals: extraction.pixelPitch, mode: "insensitive" }, environment: extraction.environment, status: { in: ["SENT", "ACCEPTED", "VIEWED", "EXPIRED"] } },
    orderBy: [{ createdAt: "desc" }], take: 30,
    select: { id: true, quotationNumber: true, createdAt: true, screenType: true, screenWidth: true, screenHeight: true, screenDimensionUnit: true, installationLocation: true, projectDescription: true, items: { orderBy: { sortOrder: "asc" }, select: { category: true, description: true, quantity: true, unitCost: true, lineTotal: true } } },
  });
  return matches.map((quote) => ({
    id: quote.id, quotationNumber: quote.quotationNumber, date: quote.createdAt.toISOString(),
    screenType: quote.screenType, width: quote.screenWidth?.toNumber() ?? null, height: quote.screenHeight?.toNumber() ?? null,
    unit: quote.screenDimensionUnit, location: quote.installationLocation,
    mounting: /pole/i.test(quote.projectDescription ?? "") ? "pole" : /wall/i.test(quote.projectDescription ?? "") ? "wall" : "unconfirmed",
    items: quote.items.map((item) => ({ category: item.category, description: item.description, quantity: item.quantity.toNumber(), unitPrice: item.unitCost.toNumber(), total: item.lineTotal.toNumber() })),
  }));
}

type ContactReader = Pick<Prisma.TransactionClient, "contact">;

export async function findQuickEnquiryCustomerMatches(db: ContactReader, mobile: string): Promise<CustomerMatch[]> {
  const normalized = normalizeCustomerPhone(mobile);
  if (!normalized) return [];
  const contacts = await db.contact.findMany({
    where: { OR: [{ mobile: { not: null } }, { phone: { not: null } }] },
    select: { id: true, firstName: true, lastName: true, mobile: true, phone: true, email: true, company: { select: { name: true, address: true } } },
    orderBy: { createdAt: "desc" },
  });
  return contacts.filter((contact) => normalizeCustomerPhone(contact.mobile || contact.phone || "") === normalized).map((contact) => ({
    id: contact.id,
    name: `${contact.firstName} ${contact.lastName ?? ""}`.trim(),
    companyName: contact.company?.name ?? "",
    phone: contact.mobile || contact.phone || "",
    email: contact.email ?? "",
    address: contact.company?.address ?? "",
  }));
}

export type QuickEnquiryRecordInput = {
  submissionId: string;
  employeeId: string;
  customer: { name: string; mobile: string; companyName: string; email: string; location: string; selectedContactId: string | null };
  originalDescription: string;
  originalExtraction: QuickExtraction;
  confirmedExtraction: QuickExtraction;
  extractedAt: Date;
  gstRateSource: "ai" | "configured" | "";
};

function splitName(value: string) {
  const [firstName, ...rest] = value.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") || null };
}

async function findOrCreateCompany(tx: Prisma.TransactionClient, name: string, address: string | null) {
  const cleanName = name.trim();
  if (!cleanName) return null;
  const existing = await tx.company.findFirst({ where: { name: { equals: cleanName, mode: "insensitive" } } });
  if (existing) return existing;
  return tx.company.create({ data: { name: cleanName, address } });
}

function decimal(value: number) { return new Prisma.Decimal(value.toFixed(2)); }

export async function createQuickEnquiryRecords(tx: Prisma.TransactionClient, input: QuickEnquiryRecordInput) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.submissionId}))::text`;
  const prior = await tx.$queryRaw<Array<{ leadId: string; enquiryNumber: string; quotationId: string; quotationNumber: string }>>`
    SELECT DISTINCT l."id" AS "leadId", l."enquiry_number" AS "enquiryNumber", q."id" AS "quotationId", q."quotation_number" AS "quotationNumber"
    FROM "activities" a JOIN "leads" l ON l."id" = a."lead_id"
    JOIN "quotations" q ON q."lead_id" = l."id"
    WHERE a."metadata"->>'submissionId' = ${input.submissionId}
  `;
  if (prior[0]) return { leadId: prior[0].leadId, enquiryNumber: prior[0].enquiryNumber, quotations: prior.map((item) => ({ id: item.quotationId, quotationNumber: item.quotationNumber, mountingType: null })) };
  const status = await tx.leadStatus.findUnique({ where: { code: "NEW" }, select: { id: true } });
  if (!status) throw new Error("New lead status is missing.");

  const normalizedPhone = normalizeCustomerPhone(input.customer.mobile);
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${normalizedPhone}))::text`;
  const matches = await findQuickEnquiryCustomerMatches(tx, input.customer.mobile);
  const selected = input.customer.selectedContactId
    ? matches.find((match) => match.id === input.customer.selectedContactId)
    : matches[0];
  if (input.customer.selectedContactId && !selected) throw new Error("That customer match no longer matches the supplied mobile number. Analyse the number again.");
  if (!input.customer.selectedContactId && matches.length) {
    const existing = await tx.lead.findFirst({
      where: { contactId: { in: matches.map((match) => match.id) }, sourceLabel: "AI Quick Enquiry", customerNotes: input.originalDescription },
      orderBy: { createdAt: "desc" },
      include: { quotations: { orderBy: { version: "asc" }, select: { id: true, quotationNumber: true, projectDescription: true } } },
    });
    if (existing?.quotations.length) return {
      leadId: existing.id,
      enquiryNumber: existing.enquiryNumber,
      quotations: existing.quotations.map((quote) => ({
        id: quote.id,
        quotationNumber: quote.quotationNumber,
        mountingType: /pole mounted/i.test(quote.projectDescription ?? "") ? "POLE_MOUNTED" : /wall mounted/i.test(quote.projectDescription ?? "") ? "WALL_MOUNTED" : null,
      })),
    };
  }

  const companyName = input.customer.companyName.trim() || selected?.companyName || "";
  const location = input.confirmedExtraction.installationLocation?.trim() || input.customer.location.trim();
  const company = await findOrCreateCompany(tx, companyName, input.customer.location.trim() || null);
  const selectedContact = selected ? await tx.contact.findUnique({ where: { id: selected.id }, select: { id: true, companyId: true, firstName: true, lastName: true, mobile: true, phone: true, email: true } }) : null;
  if (selected && !selectedContact) throw new Error("The selected customer could not be found.");

  const contact = selectedContact ?? await tx.contact.create({
    data: {
      ...splitName(input.customer.name),
      companyId: company?.id ?? null,
      mobile: input.customer.mobile.trim(),
      email: input.customer.email.trim() || null,
    },
    select: { id: true, companyId: true, firstName: true, lastName: true, mobile: true, phone: true, email: true },
  });
  const linkedCompanyId = company?.id ?? contact.companyId;
  const displayName = `${contact.firstName} ${contact.lastName ?? ""}`.trim();
  const extraction = input.confirmedExtraction;
  const productTitle = extraction.productType?.trim() || (extraction.boardType ? extraction.boardType.toLowerCase().replaceAll("_", " ") : "LED sign board");
  const lead = await tx.lead.create({
    data: {
      enquiryNumber: `ENQ-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8).toUpperCase()}`,
      title: `${productTitle} enquiry`,
      contactId: contact.id,
      companyId: linkedCompanyId,
      statusId: status.id,
      assignedToId: input.employeeId,
      createdById: input.employeeId,
      sourceChannel: "MANUAL",
      sourceLabel: "AI Quick Enquiry",
      currency: "INR",
      customerNotes: input.originalDescription,
      isTestData: false,
      requirements: {
        create: {
          boardType: extraction.boardType,
          width: extraction.width === null ? null : new Prisma.Decimal(extraction.width),
          height: extraction.height === null ? null : new Prisma.Decimal(extraction.height),
          dimensionUnit: extraction.dimensionUnit,
          installationEnvironment: extraction.environment,
          materialRequirements: extraction.materialSpecifications,
          lightingRequirements: extraction.lightingSpecifications,
          quantity: extraction.quantity,
          installationAddress: location || null,
          customerRequirements: input.originalDescription,
        },
      },
      activities: {
        create: {
          actorId: input.employeeId,
          type: "NOTE",
          subject: "AI Quick Enquiry created",
          body: "Enquiry and draft quotation created from the customer requirement.",
          metadata: {
            channel: "AI_QUICK_ENQUIRY",
            originalDescription: input.originalDescription,
            originalExtraction: input.originalExtraction,
            confirmedExtraction: extraction,
            extractedAt: input.extractedAt.toISOString(),
            gstRateSource: input.gstRateSource,
            submissionId: input.submissionId,
            createdAt: new Date().toISOString(),
            customerContactId: contact.id,
          } as Prisma.InputJsonValue,
        },
      },
    },
    select: { id: true, enquiryNumber: true },
  });

  const totals = calculateQuickEnquiryDraft(extraction);
  const unit = extraction.dimensionUnit;
  const mountingOptions = extraction.mountingTypes.length ? extraction.mountingTypes : [null];
  const quotes = [];
  for (const [optionIndex, mountingType] of mountingOptions.entries()) {
  const quotationNumber = await nextQuotationNumber(tx);
  const optionLabel = mountingType === "WALL_MOUNTED" ? "Wall mounted" : mountingType === "POLE_MOUNTED" ? "Pole mounted" : mountingType === "OTHER" ? "Mounting to confirm" : null;
  const quote = await tx.quotation.create({
    data: {
      quotationNumber,
      publicAccessToken: newPublicQuotationToken(),
      leadId: lead.id,
      createdById: input.employeeId,
      version: optionIndex + 1,
      currency: "INR",
      customerName: displayName,
      companyName: company?.name ?? selected?.companyName ?? (input.customer.companyName.trim() || null),
      customerPhone: contact.mobile || contact.phone || input.customer.mobile.trim(),
      customerEmail: contact.email || input.customer.email.trim() || null,
      billingAddress: company?.address ?? selected?.address ?? null,
      installationLocation: location || null,
      screenType: extraction.productType || productTitle,
      environment: extraction.environment,
      screenDimensionUnit: unit,
      pixelPitch: extraction.pixelPitch,
      screenWidth: extraction.width === null ? null : new Prisma.Decimal(extraction.width),
      screenHeight: extraction.height === null ? null : new Prisma.Decimal(extraction.height),
      screenArea: extraction.width !== null && extraction.height !== null ? new Prisma.Decimal((extraction.width * extraction.height).toFixed(3)) : null,
      cabinetQuantity: extraction.quantity,
      cabinetDimensions: extraction.cabinetDimensions,
      controllerDetails: extraction.controllerCost === null ? null : "Controller included in commercial offer",
      projectDescription: [optionLabel ? `Alternative: ${optionLabel}.` : null, extraction.additionalRequirements, input.originalDescription].filter(Boolean).join("\n"),
      productAmount: decimal(extraction.materialCost ?? 0),
      controllerAmount: decimal(extraction.controllerCost ?? 0),
      installationAmount: decimal(extraction.installationCost ?? 0),
      transportationAmount: decimal(extraction.transportationCost ?? 0),
      additionalAmount: decimal(extraction.additionalCost ?? 0),
      discountAmount: decimal(totals.discountAmount),
      taxableAmount: decimal(totals.taxableAmount),
      subtotal: decimal(totals.subtotal),
      taxRate: totals.taxRate === null ? null : new Prisma.Decimal(totals.taxRate.toFixed(3)),
      taxAmount: totals.taxAmount === null ? null : decimal(totals.taxAmount),
      totalAmount: totals.totalAmount === null ? null : decimal(totals.totalAmount),
      pendingFields: [
        ...(extraction.materialCost === null ? ["Product / material price"] : []),
        ...(extraction.controllerCost === null ? ["Controller price"] : []),
        ...(extraction.installationCost === null ? ["Installation charges"] : []),
        ...(extraction.transportationCost === null ? ["Transportation charges"] : []),
        ...(extraction.additionalCost === null ? ["Additional charges"] : []),
        ...(extraction.discount === null || totals.discountExceedsSubtotal ? [totals.discountExceedsSubtotal ? "Discount exceeds subtotal" : "Discount"] : []),
        ...(extraction.gstRate === null ? ["GST rate"] : []),
        ...(extraction.width === null || extraction.height === null ? ["Screen dimensions"] : []),
        ...(extraction.dimensionUnit === null ? ["Dimension unit"] : []),
        ...(mountingType === "POLE_MOUNTED" ? ["Pole structure and foundation technical scope"] : mountingType === "WALL_MOUNTED" ? ["Wall structure and anchoring technical scope"] : []),
        ...(input.customer.email.trim() ? [] : ["Customer email"]),
        ...(input.customer.location.trim() ? [] : ["Installation location"]),
      ],
      customerNotes: input.originalDescription,
      items: {
        create: [
          ...(extraction.materialCost !== null ? [{ category: "MATERIAL" as const, description: `${productTitle} · material/product cost`, quantity: new Prisma.Decimal(1), unitCost: decimal(extraction.materialCost), lineTotal: decimal(extraction.materialCost), sortOrder: 0 }] : []),
          ...(extraction.controllerCost !== null ? [{ category: "LED_COMPONENT" as const, description: "LED controller", quantity: new Prisma.Decimal(1), unitCost: decimal(extraction.controllerCost), lineTotal: decimal(extraction.controllerCost), sortOrder: 1 }] : []),
          ...(extraction.installationCost !== null ? [{ category: "INSTALLATION" as const, description: "Installation charges", quantity: new Prisma.Decimal(1), unitCost: decimal(extraction.installationCost), lineTotal: decimal(extraction.installationCost), sortOrder: 2 }] : []),
          ...(extraction.transportationCost !== null ? [{ category: "TRANSPORTATION" as const, description: "Transportation charges", quantity: new Prisma.Decimal(1), unitCost: decimal(extraction.transportationCost), lineTotal: decimal(extraction.transportationCost), sortOrder: 3 }] : []),
          ...(extraction.additionalCost !== null ? [{ category: "OTHER" as const, description: "Additional charges", quantity: new Prisma.Decimal(1), unitCost: decimal(extraction.additionalCost), lineTotal: decimal(extraction.additionalCost), sortOrder: 4 }] : []),
        ],
      },
    },
    select: { id: true },
  });
  quotes.push({ id: quote.id, quotationNumber, mountingType });
  await tx.activity.create({
    data: {
      leadId: lead.id,
      actorId: input.employeeId,
      type: "QUOTATION",
      subject: "Quotation alternative created from AI Quick Enquiry",
      body: `${quotationNumber} (${optionLabel ?? "standard option"}) created as a draft from AI Quick Enquiry.`,
      metadata: { quotationNumber, mountingType, subtotal: totals.subtotal, totalAmount: totals.totalAmount, submissionId: input.submissionId } as Prisma.InputJsonValue,
    },
  });
  }

  return { leadId: lead.id, enquiryNumber: lead.enquiryNumber, quotations: quotes };
}
