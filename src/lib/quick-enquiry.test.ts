import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { calculateQuickEnquiryArea, calculateQuickEnquiryDraft, calculateQuickEnquiryQuotation, quickExtractionSchema } from "@/lib/quick-enquiry-schema";
import { normalizeCustomerPhone, isValidCustomerPhone } from "@/lib/quick-enquiry-phone";
import { normalizeQuickEnquiryExtraction } from "@/lib/quick-enquiry-normalize";
import { createQuickEnquiryRecords, findQuickEnquiryCustomerMatches } from "@/lib/quick-enquiry-service";
import type { QuickExtraction } from "@/lib/quick-enquiry-schema";

test("quick extraction rejects negative values and calculates area", () => {
  const extraction: QuickExtraction = {
    boardType: "DIGITAL_DISPLAY", productType: "Outdoor LED display", environment: "OUTDOOR", pixelPitch: "P5",
    width: 2, height: 3, dimensionUnit: "METER", mountingTypes: [], quantity: 1, cabinetDimensions: null, installationLocation: null,
    materialSpecifications: null, lightingSpecifications: null, additionalRequirements: null,
    materialCost: 2000, installationCost: 500, transportationCost: null, controllerCost: null, additionalCost: null,
    discount: null, gstRate: 18, ambiguityWarnings: [],
  };
  assert.equal(quickExtractionSchema.safeParse(extraction).success, true);
  assert.equal(quickExtractionSchema.safeParse({ ...extraction, materialCost: -1 }).success, false);
  assert.equal(calculateQuickEnquiryArea(2, 3), 6);
  assert.equal(calculateQuickEnquiryArea(null, 3), null);
});

test("commercial totals require explicit zero charges and round correctly", () => {
  const totals = calculateQuickEnquiryQuotation({
    materialCost: 2000,
    installation: { value: 500, notApplicable: false },
    transportation: { value: null, notApplicable: true },
    controller: { value: null, notApplicable: true },
    additional: { value: null, notApplicable: true },
    discount: { value: 100, notApplicable: false },
    gstRate: 18,
  });
  assert.deepEqual(totals, {
    productAmount: 2000, controllerAmount: 0, installationAmount: 500, transportationAmount: 0,
    additionalAmount: 0, discountAmount: 100, subtotal: 2500, taxableAmount: 2400,
    taxRate: 18, taxAmount: 432, totalAmount: 2832,
  });
  assert.throws(() => calculateQuickEnquiryQuotation({
    materialCost: 2000, installation: { value: null, notApplicable: false }, transportation: { value: null, notApplicable: true },
    controller: { value: null, notApplicable: true }, additional: { value: null, notApplicable: true },
    discount: { value: null, notApplicable: true }, gstRate: 18,
  }), /installation charges/i);
  assert.throws(() => calculateQuickEnquiryQuotation({
    materialCost: 2000, installation: { value: null, notApplicable: true }, transportation: { value: null, notApplicable: true },
    controller: { value: null, notApplicable: true }, additional: { value: null, notApplicable: true },
    discount: { value: 2500, notApplicable: false }, gstRate: 18,
  }), /discount cannot exceed/i);
});

test("incomplete commercial information creates a draft subtotal without inventing GST", () => {
  const totals = calculateQuickEnquiryDraft({
    materialCost: 2000, installationCost: 5000, transportationCost: 2000,
    controllerCost: null, additionalCost: null, discount: null, gstRate: null,
  });
  assert.equal(totals.subtotal, 9000);
  assert.equal(totals.taxRate, null);
  assert.equal(totals.taxAmount, null);
  assert.equal(totals.totalAmount, null);
});

test("WhatsApp style P4 request preserves both mounts and confirmed feet without hallucinating prices", () => {
  const requirement = "Hi mujhe ek client k liye P4 outdoor 8 by 12 ki wall mount and pole mounted screen ka estimate bana k dewo with photo and also mention each and every point like controller and structure and installation and all and each costing as u have already data from previous quotation. Dimensions confirmed: 8 × 12 feet = 96 sq. ft.";
  const base: QuickExtraction = {
    boardType: null, productType: null, environment: null, pixelPitch: null, width: null, height: null,
    dimensionUnit: null, mountingTypes: [], quantity: null, cabinetDimensions: null, installationLocation: null,
    materialSpecifications: null, lightingSpecifications: null, additionalRequirements: null,
    materialCost: 0, installationCost: 108.56, transportationCost: 0, controllerCost: 0, additionalCost: 0,
    discount: 0, gstRate: 18, ambiguityWarnings: [],
  };
  const extraction = normalizeQuickEnquiryExtraction(base, requirement);
  assert.equal(extraction.boardType, "DIGITAL_DISPLAY");
  assert.equal(extraction.environment, "OUTDOOR");
  assert.equal(extraction.pixelPitch, "P4");
  assert.equal(extraction.width, 8);
  assert.equal(extraction.height, 12);
  assert.equal(extraction.dimensionUnit, "FOOT");
  assert.deepEqual(extraction.mountingTypes, ["WALL_MOUNTED", "POLE_MOUNTED"]);
  assert.deepEqual([extraction.materialCost, extraction.controllerCost, extraction.installationCost, extraction.transportationCost, extraction.additionalCost, extraction.gstRate], [null, null, null, null, null, null]);
});

test("phone normalization recognizes Indian formats", () => {
  assert.equal(normalizeCustomerPhone("+91 98765 43210"), "919876543210");
  assert.equal(normalizeCustomerPhone("09876543210"), "919876543210");
  assert.equal(isValidCustomerPhone("+91 98765 43210"), true);
  assert.equal(isValidCustomerPhone("123"), false);
});

test("database customer matching and lead plus quotation creation roll back cleanly", { timeout: 30000 }, async (context) => {
  if (!process.env.DATABASE_URL) return context.skip("DATABASE_URL is not configured");
  const { prisma } = await import("@/lib/prisma");
  const employee = await prisma.user.findFirst({ where: { isActive: true }, select: { id: true } });
  if (!employee) return context.skip("No active CRM user is available for the integration test");
  const suffix = randomUUID().slice(0, 8);
  const mobile = `9${suffix.replace(/\D/g, "").padEnd(9, "1").slice(0, 9)}`;
  const inputExtraction: QuickExtraction = {
    boardType: "DIGITAL_DISPLAY", productType: "P4 Outdoor LED screen", environment: "OUTDOOR", pixelPitch: "P4",
    width: 8, height: 12, dimensionUnit: null, mountingTypes: ["WALL_MOUNTED", "POLE_MOUNTED"], quantity: 1, cabinetDimensions: null, installationLocation: "Test location",
    materialSpecifications: null, lightingSpecifications: null, additionalRequirements: null,
    materialCost: 2000, installationCost: 5000, transportationCost: 2000, controllerCost: null, additionalCost: null,
    discount: null, gstRate: null, ambiguityWarnings: [],
  };
  class Rollback extends Error {}
  try {
    await prisma.$transaction(async (tx) => {
      const matchContact = await tx.contact.create({ data: { firstName: `Quick Enquiry ${suffix}`, mobile } });
      const matches = await findQuickEnquiryCustomerMatches(tx, `+91 ${mobile}`);
      assert.equal(matches.some((match) => match.id === matchContact.id), true);
      const input = {
        submissionId: randomUUID(),
        employeeId: employee.id,
        customer: { name: `Quick Enquiry ${suffix}`, mobile, companyName: `Quick Enquiry Co ${suffix}`, email: "", location: "Integration test", selectedContactId: matchContact.id },
        originalDescription: "Hi mujhe ek client k liye P4 outdoor 8 by 12 ki wall mount and pole mounted screen ka estimate bana k dewo with photo and also mention each and every point like controller and structure and installation and all and each costing as u have already data from previous quotation.",
        originalExtraction: inputExtraction, confirmedExtraction: inputExtraction, extractedAt: new Date(), gstRateSource: "",
      } as const;
      const created = await createQuickEnquiryRecords(tx, input);
      assert.ok(created.leadId);
      assert.equal(created.quotations.length, 2);
      assert.ok(created.quotations.every((quote) => /^QUO-\d{4}-\d{5}$/.test(quote.quotationNumber)));
      const quotation = await tx.quotation.findUnique({ where: { id: created.quotations[0]!.id }, include: { items: true, lead: true } });
      assert.equal(quotation?.leadId, created.leadId);
      const secondQuotation = await tx.quotation.findUnique({ where: { id: created.quotations[1]!.id } });
      assert.equal(secondQuotation?.leadId, created.leadId);
      assert.match(secondQuotation?.projectDescription ?? "", /Pole mounted/);
      assert.equal(quotation?.items.length, 3);
      assert.equal(quotation?.subtotal.toNumber(), 9000);
      assert.equal(quotation?.taxRate, null);
      assert.equal(quotation?.taxAmount, null);
      assert.equal(quotation?.totalAmount, null);
      assert.ok(quotation?.pendingFields.includes("GST rate"));
      assert.ok(quotation?.publicAccessToken);
      const retried = await createQuickEnquiryRecords(tx, { ...input, submissionId: randomUUID(), customer: { ...input.customer, selectedContactId: null } });
      assert.equal(retried.leadId, created.leadId);
      assert.equal(retried.quotations.length, 2);
      await tx.quotationRevision.create({ data: { quotationId: created.quotations[0]!.id, revision: 1, changedById: employee.id, snapshot: JSON.parse(JSON.stringify(quotation)) } });
      await tx.quotation.update({ where: { id: created.quotations[0]!.id }, data: { controllerAmount: 0, additionalAmount: 0, discountAmount: 0, taxableAmount: 9000, taxRate: 18, taxAmount: 1620, totalAmount: 10620, pendingFields: [] } });
      const updated = await tx.quotation.findUnique({ where: { id: created.quotations[0]!.id }, include: { revisions: true } });
      assert.equal(updated?.totalAmount?.toNumber(), 10620);
      assert.equal(updated?.revisions.length, 1);
      assert.equal(updated?.publicAccessToken, quotation?.publicAccessToken);
      throw new Rollback("rollback test records");
    }, { timeout: 20000 });
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
});
