"use client";

import { useMemo, useState } from "react";

type LeadOption = { id: string; label: string; customerName: string; companyName: string; customerPhone: string; customerEmail: string; billingAddress: string };
type Props = { leads: LeadOption[]; action: (formData: FormData) => void | Promise<void>; initial?: Record<string, string>; lockedLeadLabel?: string; originalRequirement?: string };
const inputClass = "mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
const areaClass = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

export function QuotationForm({ leads, action, initial = {}, lockedLeadLabel, originalRequirement }: Props) {
  const [values, setValues] = useState({
    cabinetQuantity: initial.cabinetQuantity ?? "1", productUnitPrice: initial.productUnitPrice ?? "0",
    controllerAmount: initial.controllerAmount ?? "0", installationAmount: initial.installationAmount ?? "0",
    transportationAmount: initial.transportationAmount ?? "0", additionalAmount: initial.additionalAmount ?? "0",
    discountAmount: initial.discountAmount ?? "0", taxRate: initial.taxRate ?? "18", screenWidth: initial.screenWidth ?? "", screenHeight: initial.screenHeight ?? "", screenDimensionUnit: initial.screenDimensionUnit ?? "METER",
  });
  const [customer, setCustomer] = useState({ name: initial.customerName ?? "", company: initial.companyName ?? "", phone: initial.customerPhone ?? "", email: initial.customerEmail ?? "", address: initial.billingAddress ?? "" });
  const totals = useMemo(() => {
    const money = (key: keyof typeof values) => Math.max(0, Number(values[key]) || 0);
    const subtotal = money("productUnitPrice") * (Number(values.cabinetQuantity) || 1) + money("controllerAmount") + money("installationAmount") + money("transportationAmount") + money("additionalAmount");
    const discount = Math.min(subtotal, money("discountAmount"));
    const taxable = Math.max(0, subtotal - discount);
    const gst = taxable * Math.min(100, money("taxRate")) / 100;
    return { subtotal, discount, taxable, gst, total: taxable + gst, area: (Number(values.screenWidth) || 0) * (Number(values.screenHeight) || 0) };
  }, [values]);
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement>) => setValues((prev) => ({ ...prev, [key]: event.target.value }));
  const field = (label: string, name: string, opts: { type?: string; min?: number; step?: string; defaultValue?: string; required?: boolean; onChange?: React.ChangeEventHandler<HTMLInputElement> } = {}) => <label className="text-xs font-semibold text-slate-700">{label}<input name={name} type={opts.type ?? "text"} min={opts.min} step={opts.step} defaultValue={opts.defaultValue} required={opts.required} onChange={opts.onChange} className={inputClass} /></label>;
  const amount = (label: string, name: keyof typeof values, helper?: string) => <label className="text-xs font-semibold text-slate-700">{label}<input name={name} type="number" min="0" step="0.01" value={values[name]} onChange={set(name)} className={inputClass} /><span className="mt-1 block text-[11px] font-normal text-slate-500">{helper ?? "₹" + (Number(values[name]) || 0).toLocaleString("en-IN")}</span></label>;

  return <form action={action} className="space-y-5">
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-sm font-semibold">Customer details</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
      {lockedLeadLabel ? <div className="sm:col-span-2"><input type="hidden" name="leadId" value={initial.leadId ?? ""} /><p className="text-xs font-semibold text-slate-700">Linked CRM enquiry</p><p className={`${inputClass} flex items-center bg-slate-50`}>{lockedLeadLabel}</p></div> : <label className="text-xs font-semibold text-slate-700 sm:col-span-2">CRM lead<select name="leadId" required defaultValue={initial.leadId ?? ""} className={inputClass} onChange={(event) => { const lead = leads.find((item) => item.id === event.target.value); if (lead) setCustomer({ name: lead.customerName, company: lead.companyName, phone: lead.customerPhone, email: lead.customerEmail, address: lead.billingAddress }); }}><option value="" disabled>Select an enquiry</option>{leads.map((lead) => <option key={lead.id} value={lead.id}>{lead.label}</option>)}</select></label>}
      {originalRequirement && <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-xs sm:col-span-2"><p className="font-semibold text-emerald-900">Original AI Quick Enquiry text</p><p className="mt-1 whitespace-pre-wrap font-normal text-slate-700">{originalRequirement}</p></div>}
      <label className="text-xs font-semibold text-slate-700">Customer name<input name="customerName" required value={customer.name} onChange={(e) => setCustomer((old) => ({ ...old, name: e.target.value }))} className={inputClass} /></label>
      <label className="text-xs font-semibold text-slate-700">Company name<input name="companyName" value={customer.company} onChange={(e) => setCustomer((old) => ({ ...old, company: e.target.value }))} className={inputClass} /></label>
      <label className="text-xs font-semibold text-slate-700">Phone number<input name="customerPhone" type="tel" value={customer.phone} onChange={(e) => setCustomer((old) => ({ ...old, phone: e.target.value }))} className={inputClass} /></label>
      <label className="text-xs font-semibold text-slate-700">Email<input name="customerEmail" type="email" value={customer.email} onChange={(e) => setCustomer((old) => ({ ...old, email: e.target.value }))} className={inputClass} /></label>
      <label className="text-xs font-semibold text-slate-700 sm:col-span-2">Billing address<textarea name="billingAddress" rows={2} value={customer.address} onChange={(e) => setCustomer((old) => ({ ...old, address: e.target.value }))} className={areaClass} /></label>
      <label className="text-xs font-semibold text-slate-700 sm:col-span-2">Installation location<textarea name="installationLocation" rows={2} defaultValue={initial.installationLocation} className={areaClass} /></label>
    </div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-sm font-semibold">Project details</h2><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {field("Screen type", "screenType", { defaultValue: initial.screenType })}
      <label className="text-xs font-semibold text-slate-700">Installation environment<select name="environment" defaultValue={initial.environment ?? ""} className={inputClass}><option value="">Not specified</option><option value="INDOOR">Indoor</option><option value="OUTDOOR">Outdoor</option></select></label>
      {field("Pixel pitch", "pixelPitch", { defaultValue: initial.pixelPitch })}
      <label className="text-xs font-semibold text-slate-700">Dimension unit<select name="screenDimensionUnit" value={values.screenDimensionUnit} onChange={(event) => setValues((prev) => ({ ...prev, screenDimensionUnit: event.target.value }))} className={inputClass}><option value="MM">Millimeters</option><option value="CM">Centimeters</option><option value="METER">Meters</option><option value="INCH">Inches</option><option value="FOOT">Feet</option></select></label>
      {field(`Screen width (${values.screenDimensionUnit.toLowerCase()})`, "screenWidth", { type: "number", min: 0, step: "0.01", defaultValue: values.screenWidth, onChange: set("screenWidth") })}
      {field(`Screen height (${values.screenDimensionUnit.toLowerCase()})`, "screenHeight", { type: "number", min: 0, step: "0.01", defaultValue: values.screenHeight, onChange: set("screenHeight") })}
      <div className="rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">Calculated area <strong className="ml-2">{totals.area.toFixed(2)} {values.screenDimensionUnit === "FOOT" ? "ft²" : values.screenDimensionUnit === "INCH" ? "in²" : values.screenDimensionUnit === "CM" ? "cm²" : values.screenDimensionUnit === "MM" ? "mm²" : "m²"}</strong><input type="hidden" name="screenAreaDisplay" value={totals.area.toFixed(3)} readOnly /></div>
      {field("Cabinet quantity", "cabinetQuantity", { type: "number", min: 1, step: "1", defaultValue: values.cabinetQuantity, onChange: set("cabinetQuantity") })}
      {field("Cabinet dimensions", "cabinetDimensions", { defaultValue: initial.cabinetDimensions })}
      {field("Refresh rate", "refreshRate", { defaultValue: initial.refreshRate })}
      {field("Resolution / controller details", "controllerDetails", { defaultValue: initial.controllerDetails })}
      <label className="text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">Project description<textarea name="projectDescription" rows={3} defaultValue={initial.projectDescription} className={areaClass} /></label>
    </div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-sm font-semibold">Commercial offer (INR)</h2><p className="mt-1 text-xs text-slate-500">Enter unit price and quantity for cabinets. Other values are line totals.</p><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {amount("Product / cabinet unit price", "productUnitPrice")}{amount("Controller price", "controllerAmount")}{amount("Installation charges", "installationAmount")}{amount("Transportation", "transportationAmount")}{amount("Additional charges", "additionalAmount")}{amount("Discount", "discountAmount")}{amount("GST (%)", "taxRate")}
      {field("Valid until", "validUntil", { type: "date", defaultValue: initial.validUntil })}
    </div><dl className="mt-5 grid gap-2 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2"><div className="flex justify-between"><dt>Subtotal</dt><dd>₹{totals.subtotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</dd></div><div className="flex justify-between"><dt>Discount</dt><dd>− ₹{totals.discount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</dd></div><div className="flex justify-between"><dt>Taxable amount</dt><dd>₹{totals.taxable.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</dd></div><div className="flex justify-between"><dt>GST ({values.taxRate || 0}%)</dt><dd>₹{totals.gst.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</dd></div><div className="flex justify-between border-t border-slate-200 pt-2 font-bold sm:col-span-2"><dt>Grand total</dt><dd>₹{totals.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</dd></div></dl><label className="mt-4 block text-xs font-semibold text-slate-700">Customer notes<textarea name="customerNotes" rows={2} defaultValue={initial.customerNotes} className={areaClass} /></label></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"><h2 className="text-sm font-semibold">Terms and support</h2><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Payment terms<textarea name="paymentTerms" rows={3} defaultValue={initial.paymentTerms} className={areaClass} /></label><label className="text-xs font-semibold text-slate-700">Warranty and support<textarea name="warranty" rows={3} defaultValue={initial.warranty} className={areaClass} /></label></div></section>
    <div className="flex justify-end"><button className="h-11 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800">Save quotation</button></div>
  </form>;
}
