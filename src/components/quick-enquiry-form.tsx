"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { createQuickEnquiryAction, type QuickEnquiryCreateState } from "@/app/quick-enquiry/actions";

const fieldClass = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
const initialState: QuickEnquiryCreateState = {};

export function QuickEnquiryForm() {
  const [session, setSession] = useState(0);
  return <QuickEnquiryWorkflow key={session} onNew={() => setSession((value) => value + 1)} />;
}

function QuickEnquiryWorkflow({ onNew }: { onNew: () => void }) {
  const [state, action, pending] = useActionState(createQuickEnquiryAction, initialState);
  const [submissionId] = useState(() => crypto.randomUUID());
  const result = state.result;
  if (result) return <section className="space-y-5 rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6">
    <div><p className="text-sm font-semibold text-emerald-800">Enquiry and draft quotation created</p><p className="mt-1 text-xs text-slate-500">The quotation is marked draft and subject to confirmation while details are missing.</p></div>
    <article className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Enquiry</p><p className="mt-1 font-semibold">{result.enquiryNumber}</p><Link href={`/leads/${result.enquiryId}`} className="mt-3 inline-flex text-sm font-semibold text-emerald-700">Edit enquiry →</Link></article>
    <div className="grid gap-3 sm:grid-cols-2">{result.quotations.map((quote, index) => <article key={quote.quotationId} className="rounded-xl border border-slate-200 p-4"><p className="text-xs font-semibold text-emerald-700">Option {index === 0 ? "A" : "B"} · {result.extraction.mountingTypes[index]?.replaceAll("_", " ") ?? "Mounting to confirm"}</p><p className="mt-1 font-semibold">{quote.quotationNumber}</p><p className="mt-2 text-sm">Itemised total: <strong>Price confirmation required</strong></p><div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-semibold"><Link href={`/quotations/${quote.quotationId}/edit`} className="text-emerald-700">Edit</Link><Link href={`/quotations/${quote.quotationId}`} className="text-emerald-700">Preview</Link><a href={`https://wa.me/?text=${encodeURIComponent(`Please review quotation ${quote.quotationNumber}: ${quote.publicUrl}`)}`} target="_blank" rel="noreferrer" className="text-emerald-700">Share URL</a></div></article>)}</div>
    {result.quotations.length > 1 && <Link href={`/quotations/alternatives/${result.enquiryId}`} className="inline-flex h-10 items-center rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white">Open combined customer preview</Link>}
    <div className="rounded-xl border border-slate-200 p-4"><h2 className="text-sm font-semibold">Original customer requirement</h2><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{result.originalRequirement}</p><h3 className="mt-4 text-sm font-semibold">Interpreted requirements</h3><p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{result.extraction.productType || "LED display"} · {result.extraction.pixelPitch ?? "Pitch pending"} · {result.extraction.width ?? "?"} × {result.extraction.height ?? "?"} {result.extraction.dimensionUnit?.toLowerCase() ?? "unit unknown"} · {result.extraction.mountingTypes.map((item) => item.replaceAll("_", " ")).join(" and ")}</p><p className="mt-2 text-xs text-amber-800">All component amounts, subtotal, discount, GST and grand total remain pending until confirmed. Historical figures below are reference only.</p></div>
    <div className="rounded-xl border border-slate-200 p-4"><h2 className="text-sm font-semibold">Historical quotation references</h2>{result.historicalQuotes.length ? <ul className="mt-3 space-y-3">{result.historicalQuotes.map((quote) => <li key={quote.id} className="rounded-lg bg-slate-50 p-3 text-xs"><p className="font-semibold">{quote.quotationNumber} · {new Date(quote.date).toLocaleDateString("en-IN")} · {quote.mounting} reference</p><p className="mt-1 text-slate-500">{quote.screenType ?? "Display"} · {quote.width ?? "?"} × {quote.height ?? "?"} {quote.unit?.toLowerCase() ?? "unit unknown"} · {quote.location ?? "location not recorded"}</p><ul className="mt-2 space-y-1">{quote.items.map((item, itemIndex) => <li key={`${item.description}-${itemIndex}`}>{item.description}: ₹{item.total.toLocaleString("en-IN")} (historical, confirm current price)</li>)}</ul></li>)}</ul> : <p className="mt-2 text-sm text-amber-800">No matching P4 outdoor quotation history found. Price confirmation required.</p>}</div>
    <div className="rounded-xl border border-dashed border-slate-300 p-4"><h2 className="text-sm font-semibold">Reference photographs</h2><p className="mt-2 text-sm text-slate-500">No verified matching wall and pole project photographs were found. Attach reference photos from the enquiry before sharing externally.</p></div>
    {result.missing.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><h2 className="text-sm font-semibold text-amber-950">Pending information</h2><ul className="mt-2 grid list-disc gap-x-6 gap-y-1 pl-4 text-sm text-amber-900 sm:grid-cols-2">{result.missing.map((item) => <li key={item}>{item}</li>)}</ul></div>}
    <button type="button" onClick={onNew} className="h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700">Create another enquiry</button>
  </section>;

  return <form action={action} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><input type="hidden" name="submissionId" value={submissionId} />
    <label className="block text-xs font-semibold text-slate-700">Customer name<input name="customerName" required minLength={2} maxLength={160} autoComplete="name" className={fieldClass} /></label>
    <label className="block text-xs font-semibold text-slate-700">Mobile number<input name="mobile" required type="tel" maxLength={40} autoComplete="tel" placeholder="+91 98765 43210" className={fieldClass} /></label>
    <label className="block text-xs font-semibold text-slate-700">Requirement description<textarea name="requirementText" required minLength={5} maxLength={5000} rows={6} className={fieldClass} placeholder="P5 outdoor LED 2 by 2 feet, installation 5000, material 2000, transportation 2000." /><span className="mt-1 block font-normal text-slate-500">Include whatever is known. Missing details stay pending and can be added later.</span></label>
    {state.error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{state.error}</p>}
    <button type="submit" disabled={pending} className="h-11 w-full rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-wait disabled:bg-slate-400">{pending ? "Analysing and creating records…" : "Create Enquiry & Quotation"}</button>
  </form>;
}
