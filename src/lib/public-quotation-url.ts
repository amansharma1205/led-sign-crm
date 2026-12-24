export function getPublicQuotationUrl(token: string) {
  const configuredBase = process.env.APP_BASE_URL?.trim() || "http://localhost:3000";
  const base = configuredBase.replace(/\/+$/, "");
  return `${base}/quotation/${encodeURIComponent(token)}`;
}
