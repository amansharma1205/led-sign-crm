"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { toCanvas, toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import type { QuotationBranding } from "@/lib/quotation-branding";

export type QuotationDocumentData = {
  number: string;
  version: number;
  revision: number;
  createdAt: string;
  updatedAt: string;
  validUntil: string;
  customerName: string;
  companyName: string;
  phone: string;
  email: string;
  billingAddress: string;
  installationLocation: string;
  screenType: string;
  environment: string;
  pixelPitch: string;
  screenWidth: string;
  screenHeight: string;
  screenUnit: string;
  screenArea: string;
  cabinetQuantity: string;
  cabinetDimensions: string;
  refreshRate: string;
  controllerDetails: string;
  projectDescription: string;
  paymentTerms: string;
  warranty: string;
  items: { description: string; category: string; quantity: string; unitCost: string; lineTotal: string }[];
  subtotal: number;
  discount: number;
  taxable: number;
  taxRate: number | null;
  taxAmount: number | null;
  total: number | null;
  pendingFields: string[];
  draft: boolean;
};

type Props = { data: QuotationDocumentData; branding: QuotationBranding };
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const wordsUnderHundred = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function underThousand(value: number): string {
  const parts: string[] = [];
  if (value >= 100) { parts.push(`${wordsUnderHundred[Math.floor(value / 100)]} hundred`); value %= 100; }
  if (value >= 20) { parts.push(`${tens[Math.floor(value / 10)]}${value % 10 ? ` ${wordsUnderHundred[value % 10]}` : ""}`); }
  else if (value > 0) parts.push(wordsUnderHundred[value]);
  return parts.join(" ");
}
function indianIntegerWords(value: number): string {
  if (value < 1000) return underThousand(value);
  for (const [size, label] of [[10000000, "crore"], [100000, "lakh"], [1000, "thousand"]] as const) {
    if (value >= size) {
      const group = Math.floor(value / size);
      const remainder = value % size;
      return `${indianIntegerWords(group)} ${label}${remainder ? ` ${indianIntegerWords(remainder)}` : ""}`;
    }
  }
  return "";
}
function amountInWords(amount: number) {
  const paiseTotal = Math.max(0, Math.round(amount * 100));
  const rupees = Math.floor(paiseTotal / 100);
  const paise = paiseTotal % 100;
  const rupeeWords = rupees ? indianIntegerWords(rupees) : "zero";
  return `${rupeeWords} rupees${paise ? ` and ${indianIntegerWords(paise)} paise` : " only"}`.replace(/^./, (letter) => letter.toUpperCase());
}
function fileBase(number: string) { return number.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "quotation"; }
function show(value: string) { return value.trim() || "—"; }

export function QuotationDocument({ data, branding }: Props) {
  const documentRef = useRef<HTMLElement>(null);
  const [exporting, setExporting] = useState<"pdf" | "png" | null>(null);
  const [error, setError] = useState("");

  async function capture() {
    const node = documentRef.current;
    if (!node) throw new Error("The quotation preview is not ready.");
    if (document.fonts?.ready) await document.fonts.ready;
    const oldWidth = node.style.width;
    const oldMaxWidth = node.style.maxWidth;
    node.style.width = "794px";
    node.style.maxWidth = "none";
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    try { return await toCanvas(node, { backgroundColor: "#ffffff", pixelRatio: 2, cacheBust: true }); }
    finally { node.style.width = oldWidth; node.style.maxWidth = oldMaxWidth; }
  }

  async function downloadPng() {
    setError(""); setExporting("png");
    try {
      const node = documentRef.current;
      if (!node) throw new Error("The quotation preview is not ready.");
      if (document.fonts?.ready) await document.fonts.ready;
      const oldWidth = node.style.width;
      const oldMaxWidth = node.style.maxWidth;
      node.style.width = "794px";
      node.style.maxWidth = "none";
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      try {
        const image = await toPng(node, { backgroundColor: "#ffffff", pixelRatio: 2, cacheBust: true });
        const anchor = document.createElement("a"); anchor.href = image; anchor.download = `${fileBase(data.number)}.png`; anchor.click();
      } finally { node.style.width = oldWidth; node.style.maxWidth = oldMaxWidth; }
    } catch { setError("PNG export failed. Please try again after the preview has loaded."); }
    finally { setExporting(null); }
  }

  async function downloadPdf() {
    setError(""); setExporting("pdf");
    try {
      const canvas = await capture();
      const widthMm = 210;
      const heightMm = Math.max(100, (canvas.height / canvas.width) * widthMm);
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [widthMm, heightMm], compress: true });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, widthMm, heightMm, undefined, "FAST");
      pdf.save(`${fileBase(data.number)}.pdf`);
    } catch { setError("PDF export failed. Please try again after the preview has loaded."); }
    finally { setExporting(null); }
  }

  const features = [
    data.pixelPitch ? `Pixel pitch ${data.pixelPitch}` : "",
    data.environment ? `${data.environment} installation` : "",
    data.refreshRate ? `${data.refreshRate} refresh rate` : "",
    data.controllerDetails ? `Controller: ${data.controllerDetails}` : "",
    data.screenArea ? `${data.screenArea} ${data.screenUnit}² display area` : "",
  ].filter(Boolean);
  const scope = [
    data.items.some((item) => item.category === "MATERIAL" || item.category === "LED_COMPONENT") ? "LED display hardware" : "",
    data.items.some((item) => item.category === "INSTALLATION") ? "Installation service" : "",
    data.items.some((item) => item.category === "TRANSPORTATION") ? "Transportation" : "",
    data.items.some((item) => item.category === "OTHER") ? "Additional project charges" : "",
  ].filter(Boolean);
  const brandWords = branding.name.match(/^(.*?)(LED)(.*)$/i);
  const brandStart = brandWords ? brandWords[1] : branding.name;
  const brandLed = brandWords ? brandWords[2] : "";
  const brandEnd = brandWords ? brandWords[3] : "";

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">Customer quotation preview</h2><p className="mt-1 text-xs text-slate-500">Downloads use this same branded document.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={!!exporting} onClick={downloadPdf} className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-60">{exporting === "pdf" ? "Preparing PDF…" : "Download PDF"}</button><button type="button" disabled={!!exporting} onClick={downloadPng} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60">{exporting === "png" ? "Preparing PNG…" : "Download PNG"}</button></div></div>
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-100 p-3 sm:p-5">
      <article ref={documentRef} className="mx-auto w-full max-w-[794px] overflow-hidden bg-white text-slate-900 shadow-lg" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
        <div className="h-2 bg-[#e51b23]" />
        <header className="flex flex-wrap items-start justify-between gap-5 px-8 pb-6 pt-7 sm:px-10">
          <div className="flex min-w-0 items-center gap-3">{branding.logoUrl ? <Image src={branding.logoUrl} width={150} height={56} alt={`${branding.name} logo`} unoptimized className="h-14 w-auto max-w-[150px] object-contain object-left" /> : <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-2xl font-black tracking-tight text-white">T</div>}<div className="min-w-0"><div className="text-[22px] font-black leading-none tracking-[0.08em] text-black">{brandStart}<span className="text-[#e51b23]">{brandLed}</span>{brandEnd}</div><p className="mt-2 max-w-[330px] text-[11px] leading-4 text-slate-600">{branding.tagline}</p></div></div>
          <div className="min-w-0 text-left sm:text-right"><p className="inline-block bg-[#e51b23] px-3 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-white">Tech on · Always on</p><p className="mt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[#e51b23]">Commercial offer</p><h1 className="mt-0.5 text-3xl font-black tracking-tight">Price quotation</h1><p className="mt-1 text-sm font-bold text-slate-700">{data.number}</p><p className="mt-1 text-[10px] text-slate-500">Version {data.version} · Revision {data.revision}</p><p className="text-[10px] text-slate-500">Last updated {data.updatedAt}</p></div>
        </header>
        <div className="mx-8 border-t border-slate-200 sm:mx-10" />
        {data.draft && <div className="mx-8 mt-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-[10px] font-bold uppercase tracking-wide text-amber-950 sm:mx-10">Draft · Subject to confirmation{data.pendingFields.length ? ` · Pending: ${data.pendingFields.join(", ")}` : ""}</div>}
        <section className="grid gap-4 px-8 py-5 sm:grid-cols-[1fr_auto] sm:px-10">
          <div><p className="text-[9px] font-bold uppercase tracking-[0.18em] text-slate-500">Prepared for</p><h2 className="mt-1 text-lg font-bold">{show(data.customerName)}</h2>{data.companyName && <p className="mt-0.5 text-sm font-semibold text-slate-700">{data.companyName}</p>}<p className="mt-2 whitespace-pre-line text-[11px] leading-5 text-slate-600">{[data.phone, data.email, data.billingAddress].filter(Boolean).join(" · ") || "Customer contact details not provided"}</p></div>
          <div className="grid grid-cols-2 gap-x-5 gap-y-2 rounded-xl bg-slate-50 px-4 py-3 text-[10px] sm:min-w-[210px]"><div><p className="text-slate-500">Quotation date</p><p className="mt-0.5 font-semibold">{data.createdAt}</p></div><div><p className="text-slate-500">Valid until</p><p className="mt-0.5 font-semibold">{data.validUntil}</p></div><div className="col-span-2"><p className="text-slate-500">Installation location</p><p className="mt-0.5 whitespace-pre-line font-semibold">{show(data.installationLocation)}</p></div></div>
        </section>
        <section className="mx-8 rounded-xl border-2 border-[#e51b23] px-4 py-4 sm:mx-10"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="inline-block bg-[#e51b23] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-white">Project details</p><h2 className="mt-1 text-base font-bold">{show(data.screenType)}</h2></div><span className="rounded-full bg-red-50 px-3 py-1 text-[10px] font-bold text-[#c8101c]">{data.environment || "LED Signage"}</span></div><div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-[10px] sm:grid-cols-4"><div><p className="text-slate-500">Screen size</p><p className="mt-0.5 font-semibold">{data.screenWidth && data.screenHeight ? `${data.screenWidth} × ${data.screenHeight} ${data.screenUnit}` : "—"}</p></div><div><p className="text-slate-500">Total area</p><p className="mt-0.5 font-semibold">{data.screenArea ? `${data.screenArea} ${data.screenUnit}²` : "—"}</p></div><div><p className="text-slate-500">Cabinets</p><p className="mt-0.5 font-semibold">{data.cabinetQuantity || "—"}{data.cabinetDimensions ? ` · ${data.cabinetDimensions}` : ""}</p></div><div><p className="text-slate-500">Pixel pitch</p><p className="mt-0.5 font-semibold">{data.pixelPitch || "—"}</p></div></div>{data.projectDescription && <p className="mt-3 whitespace-pre-wrap border-t border-slate-100 pt-3 text-[11px] leading-5 text-slate-700">{data.projectDescription}</p>}</section>
        <section className="grid gap-4 px-8 py-5 sm:grid-cols-2 sm:px-10"><div><h2 className="border-b-2 border-[#e51b23] pb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-800">Scope & services</h2><ul className="mt-2 space-y-1.5 text-[10px] leading-4 text-slate-600">{(scope.length ? scope : ["As detailed in the commercial offer below"]).map((item) => <li key={item} className="flex gap-2"><span className="font-bold text-[#e51b23]">✓</span>{item}</li>)}</ul></div><div><h2 className="border-b-2 border-[#e51b23] pb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-800">Key features</h2><ul className="mt-2 space-y-1.5 text-[10px] leading-4 text-slate-600">{(features.length ? features : ["Project specifications are listed above"]).map((item) => <li key={item} className="flex gap-2"><span className="font-bold text-[#e51b23]">•</span>{item}</li>)}</ul></div></section>
        <section className="px-8 pb-4 sm:px-10"><div className="overflow-hidden rounded-xl border-2 border-[#e51b23]"><div className="flex items-center justify-between bg-[#e51b23] px-4 py-3 text-white"><h2 className="text-[10px] font-bold uppercase tracking-[0.15em]">Commercial offer</h2><span className="text-[10px]">All amounts in INR</span></div><table className="w-full table-fixed text-left text-[10px]"><thead className="bg-red-50 text-[9px] uppercase tracking-wide text-slate-600"><tr><th className="w-[48%] px-3 py-2.5">Description</th><th className="w-[14%] px-2 py-2.5 text-right">Qty</th><th className="w-[19%] px-2 py-2.5 text-right">Unit price</th><th className="w-[19%] px-3 py-2.5 text-right">Amount</th></tr></thead><tbody className="divide-y divide-slate-100">{data.items.length ? data.items.map((item, index) => <tr key={`${item.description}-${index}`}><td className="break-words px-3 py-2.5 font-semibold text-slate-800">{item.description}<span className="mt-0.5 block text-[8px] font-normal uppercase tracking-wide text-slate-400">{item.category}</span></td><td className="px-2 py-2.5 text-right text-slate-600">{item.quantity}</td><td className="px-2 py-2.5 text-right text-slate-600">{item.unitCost}</td><td className="px-3 py-2.5 text-right font-semibold text-slate-800">{item.lineTotal}</td></tr>) : <tr><td colSpan={4} className="px-3 py-4 text-center text-slate-500">Pricing details are being prepared.</td></tr>}</tbody></table><div className="border-t border-slate-200 bg-slate-50 px-3 py-3 sm:px-4"><dl className="ml-auto max-w-[270px] space-y-1.5 text-[10px]"><div className="flex justify-between gap-4"><dt className="text-slate-600">Subtotal</dt><dd className="font-medium">{inr.format(data.subtotal)}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-600">Discount</dt><dd className="font-medium">− {inr.format(data.discount)}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-600">Taxable amount</dt><dd className="font-medium">{inr.format(data.taxable)}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-600">GST{data.taxRate === null ? " (pending)" : ` (${data.taxRate}%)`}</dt><dd className="font-medium">{data.taxAmount === null ? "Pending" : inr.format(data.taxAmount)}</dd></div><div className="mt-2 flex justify-between gap-4 border-t border-slate-200 pt-2 text-[13px] font-bold text-[#111111]"><dt>Grand total</dt><dd className="text-[#e51b23]">{data.total === null ? "Pending confirmation" : inr.format(data.total)}</dd></div></dl></div></div>{data.total !== null && <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-[9px] leading-4 text-slate-800"><strong>Amount in words:</strong> {amountInWords(data.total)}</p>}</section>
        <section className="grid gap-3 px-8 pb-5 sm:grid-cols-3 sm:px-10"><div className="rounded-xl border-2 border-[#e51b23] p-3"><h2 className="bg-[#e51b23] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.15em] text-white">Payment terms</h2><p className="mt-2 whitespace-pre-wrap text-[9px] leading-4 text-slate-700">{data.paymentTerms || branding.paymentTerms}</p></div><div className="rounded-xl border-2 border-[#e51b23] p-3"><h2 className="bg-[#e51b23] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.15em] text-white">Why {branding.name}?</h2><p className="mt-2 whitespace-pre-wrap text-[9px] leading-4 text-slate-700">{branding.tagline}</p></div><div className="rounded-xl border-2 border-[#e51b23] p-3"><h2 className="bg-[#e51b23] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.15em] text-white">Warranty & support</h2><p className="mt-2 whitespace-pre-wrap text-[9px] leading-4 text-slate-700">{data.warranty || branding.warranty}</p></div></section>
        <footer className="border-t-4 border-[#e51b23] bg-[#111111] px-8 py-4 text-white sm:px-10"><div className="flex flex-wrap justify-between gap-x-5 gap-y-2"><div><p className="text-[13px] font-black tracking-[0.1em]">{brandStart}<span className="text-[#ef2935]">{brandLed}</span>{brandEnd}</p><p className="mt-1 text-[9px] text-slate-300">{branding.tagline}</p></div><div className="text-left text-[9px] leading-4 text-slate-200 sm:text-right">{[branding.phone, branding.email, branding.website, branding.address].filter(Boolean).map((detail) => <p key={detail}>{detail}</p>)}</div></div></footer>
      </article>
    </div>
  </div>;
}
