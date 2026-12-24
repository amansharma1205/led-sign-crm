import { quickExtractionSchema, type QuickExtraction } from "@/lib/quick-enquiry-schema";

export function normalizeQuickEnquiryExtraction(raw: unknown, requirementText: string): QuickExtraction {
  const result = quickExtractionSchema.parse(raw);
  const lower = requirementText.toLowerCase();
  const mountingTypes = new Set(result.mountingTypes);
  if (/\bwall[ -]?mount(?:ed)?\b/.test(lower)) mountingTypes.add("WALL_MOUNTED");
  if (/\bpole[ -]?mount(?:ed)?\b/.test(lower)) mountingTypes.add("POLE_MOUNTED");
  const pitchMatch = requirementText.match(/\bP\s*(\d+(?:\.\d+)?)\b/i);
  const dimensionMatch = requirementText.match(/\b(\d+(?:\.\d+)?)\s*(?:by|x|×)\s*(\d+(?:\.\d+)?)\s*(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|m|met(?:er|re)s?|inches?|in\.?|feet|foot|ft\.?|')?\b/i);
  const confirmedUnit = requirementText.match(/\b(?:millimeters?|millimetres?|centimeters?|centimetres?|meters?|metres?|inches?|feet|foot|ft\.?|mm|cm|m)\b/i)?.[0];
  const unitToken = (dimensionMatch?.[3] ?? confirmedUnit)?.toLowerCase().replaceAll(".", "");
  const dimensionUnit = unitToken ? /^(mm|millimeter|millimeters|millimetre|millimetres)$/.test(unitToken) ? "MM" : /^(cm|centimeter|centimeters|centimetre|centimetres)$/.test(unitToken) ? "CM" : /^(m|meter|meters|metre|metres)$/.test(unitToken) ? "METER" : /^(in|inch|inches|')$/.test(unitToken) ? "INCH" : "FOOT" : null;
  const hasExplicitPrices = /(?:₹|\b(?:INR|Rs\.?|rupees?)\s*\d)|\b(?:material|controller|installation|transport(?:ation)?|fabrication|structure|discount|GST|price|cost)\b[^\n\d]{0,20}\d|\d[^\n\d]{0,8}\b(?:material|controller|installation|transport(?:ation)?|fabrication|structure|discount|GST|price|cost)\b/i.test(requirementText);
  const mountingOrder = ["WALL_MOUNTED", "POLE_MOUNTED", "OTHER"] as const;
  return quickExtractionSchema.parse({
    ...result,
    boardType: result.boardType ?? (lower.includes("screen") || lower.includes("display") ? "DIGITAL_DISPLAY" : null),
    productType: result.productType ?? (pitchMatch ? `${lower.includes("outdoor") ? "Outdoor " : ""}LED screen` : null),
    environment: result.environment ?? (lower.includes("outdoor") ? "OUTDOOR" : lower.includes("indoor") ? "INDOOR" : null),
    pixelPitch: result.pixelPitch ?? (pitchMatch ? `P${pitchMatch[1]}` : null),
    width: result.width ?? (dimensionMatch ? Number(dimensionMatch[1]) : null),
    height: result.height ?? (dimensionMatch ? Number(dimensionMatch[2]) : null),
    dimensionUnit,
    mountingTypes: mountingOrder.filter((mounting) => mountingTypes.has(mounting)),
    ...(hasExplicitPrices ? {} : { materialCost: null, controllerCost: null, installationCost: null, transportationCost: null, additionalCost: null, discount: null, gstRate: null }),
  });
}
