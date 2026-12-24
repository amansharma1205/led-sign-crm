"use client";

import { useState } from "react";

type Props = {
  url: string | null;
  revoked: boolean;
  whatsappNumber: string;
  quotationNumber: string;
  customerName: string;
  totalAmount: string;
  enableAction: (formData: FormData) => void | Promise<void>;
  revokeAction: (formData: FormData) => void | Promise<void>;
};

export function PublicQuotationAccess({ url, revoked, whatsappNumber, quotationNumber, customerName, totalAmount, enableAction, revokeAction }: Props) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  async function copyUrl() {
    if (!url) return;
    setCopied(false);
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopyFailed(true);
    }
  }
  const digits = whatsappNumber.replace(/\D/g, "");
  const normalizedNumber = digits.length === 10 ? `91${digits}` : digits.startsWith("0") && digits.length === 11 ? `91${digits.slice(1)}` : digits;
  const whatsappMessage = `Hello${customerName ? ` ${customerName}` : ""}, please review quotation ${quotationNumber} for ${totalAmount}. View the latest quotation here: ${url ?? ""}`;
  const whatsappUrl = url && normalizedNumber.length >= 8 && normalizedNumber.length <= 15 ? `https://wa.me/${normalizedNumber}?text=${encodeURIComponent(whatsappMessage)}` : null;

  return <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-semibold">Public client link</h2><p className="mt-1 text-xs text-slate-500">Anyone with this secure link can view and download this quotation.</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${url ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{url ? "Active" : revoked ? "Revoked" : "Not generated"}</span></div>
    {url ? <><div className="mt-4 flex flex-col gap-2 sm:flex-row"><input aria-label="Public quotation URL" readOnly value={url} onFocus={(event) => event.currentTarget.select()} className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700" /><button type="button" onClick={copyUrl} className="h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">{copied ? "Copied" : "Copy link"}</button><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Open</a>{whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center justify-center rounded-xl bg-[#168b50] px-4 text-sm font-semibold text-white hover:bg-[#117441]">Share on WhatsApp</a>}</div>{whatsappUrl && <p className="mt-2 text-[11px] text-slate-500">WhatsApp opens with a prefilled message. Review and send it there.</p>}{copyFailed && <p role="status" className="mt-2 text-xs text-rose-700">Copy was blocked by the browser. Select the URL above and copy it.</p>}<form action={revokeAction} className="mt-3"><button className="text-xs font-semibold text-rose-700 hover:underline">Revoke public access</button></form></> : <div className="mt-4 flex items-center justify-between gap-3"><p className="text-sm text-slate-600">{revoked ? "The previous client link no longer works." : "Create a secure link for the customer."}</p><form action={enableAction}><button className="h-10 rounded-xl bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">{revoked ? "Create new link" : "Generate link"}</button></form></div>}
  </section>;
}
