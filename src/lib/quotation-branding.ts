export type QuotationBranding = {
  name: string;
  logoUrl: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  website: string;
  paymentTerms: string;
  warranty: string;
};

export function getQuotationBranding(): QuotationBranding {
  const logoUrl = process.env.QUOTATION_LOGO_URL?.trim() ?? "";
  return {
    name: process.env.QUOTATION_BRAND_NAME?.trim() || "TECHON LED",
    logoUrl: logoUrl.startsWith("/") && !logoUrl.startsWith("//") ? logoUrl : "",
    tagline: process.env.QUOTATION_BRAND_TAGLINE?.trim() || "LED display solutions for business and public spaces",
    phone: process.env.QUOTATION_COMPANY_PHONE?.trim() || "",
    email: process.env.QUOTATION_COMPANY_EMAIL?.trim() || "",
    address: process.env.QUOTATION_COMPANY_ADDRESS?.trim() || "",
    website: process.env.QUOTATION_COMPANY_WEBSITE?.trim() || "",
    paymentTerms: process.env.QUOTATION_PAYMENT_TERMS?.trim() || "Payment schedule to be agreed in writing before order confirmation.",
    warranty: process.env.QUOTATION_WARRANTY?.trim() || "Warranty coverage and support period to be confirmed in the final order agreement.",
  };
}
