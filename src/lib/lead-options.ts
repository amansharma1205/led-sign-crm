export const boardTypes = [
  { value: "GLOW_SIGN_BOARD", label: "Glow Sign Board" },
  { value: "LED_LETTER", label: "LED Letter" },
  { value: "ACRYLIC_SIGN_BOARD", label: "Acrylic Sign Board" },
  { value: "NEON_SIGN", label: "Neon Sign" },
  { value: "DIGITAL_DISPLAY", label: "Digital Display" },
  { value: "ACP_SIGN_BOARD", label: "ACP Sign Board" },
  { value: "OTHER", label: "Other" },
] as const;

export const dimensionUnits = [
  { value: "MM", label: "mm" },
  { value: "CM", label: "cm" },
  { value: "METER", label: "m" },
  { value: "INCH", label: "in" },
  { value: "FOOT", label: "ft" },
] as const;

export const leadOrigins = [
  "IndiaMART",
  "Website",
  "Referral",
  "Walk-in",
  "Social media",
  "Other",
] as const;

export const statusColors: Record<string, string> = {
  NEW: "bg-sky-50 text-sky-700 ring-sky-600/15",
  CONTACTED: "bg-indigo-50 text-indigo-700 ring-indigo-600/15",
  REQUIREMENT_RECEIVED: "bg-violet-50 text-violet-700 ring-violet-600/15",
  SITE_SURVEY: "bg-amber-50 text-amber-800 ring-amber-600/15",
  QUOTATION_SENT: "bg-orange-50 text-orange-800 ring-orange-600/15",
  NEGOTIATION: "bg-cyan-50 text-cyan-800 ring-cyan-600/15",
  WON: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  LOST: "bg-rose-50 text-rose-700 ring-rose-600/15",
};

export function humanize(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
