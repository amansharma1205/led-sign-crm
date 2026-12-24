"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { boardTypes, dimensionUnits, leadOrigins } from "@/lib/lead-options";
import { emptyLeadFormState, type LeadFormState } from "@/lib/lead-form-state";

export type LeadFormValues = {
  customerName?: string;
  companyName?: string;
  phone?: string;
  email?: string;
  sourceLabel?: string;
  boardType?: string;
  width?: string;
  height?: string;
  dimensionUnit?: string;
  installationEnvironment?: string;
  materialRequirements?: string;
  lightingRequirements?: string;
  quantity?: string;
  installationAddress?: string;
  customerRequirements?: string;
  estimatedValue?: string;
  statusCode?: string;
};

type LeadAction = (state: LeadFormState, formData: FormData) => Promise<LeadFormState>;

function FieldError({ message, id }: { message?: string; id: string }) {
  return message ? <p id={id} className="mt-1.5 text-xs font-medium text-rose-600">{message}</p> : null;
}

function SubmitButton({ editing }: { editing: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-65"
    >
      {pending ? (
        <><span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />Saving…</>
      ) : editing ? "Save changes" : "Save enquiry"}
    </button>
  );
}

export function LeadForm({
  action,
  values = {},
  editing = false,
}: {
  action: LeadAction;
  values?: LeadFormValues;
  editing?: boolean;
}) {
  const [state, formAction] = useActionState(action, emptyLeadFormState);
  const formRef = useRef<HTMLFormElement>(null);
  const submittedValues = useRef<Record<string, string> | null>(null);

  useEffect(() => {
    if (!state.message || !submittedValues.current || !formRef.current) return;

    for (const [name, value] of Object.entries(submittedValues.current)) {
      const control = formRef.current.elements.namedItem(name);
      if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) {
        control.value = value;
      }
    }
  }, [state]);

  const inputClass = "mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
  const selectClass = `${inputClass} pr-9`;
  const textareaClass = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";
  const describedBy = (field: string) => (state.fieldErrors?.[field] ? `${field}-error` : undefined);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={(event) => {
        const values: Record<string, string> = {};
        for (const [name, value] of new FormData(event.currentTarget).entries()) {
          if (typeof value === "string") values[name] = value;
        }
        submittedValues.current = values;
      }}
      className="space-y-5"
    >
      {state.message && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {state.message}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
        <div className="mb-5 flex items-start gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-sm font-bold text-emerald-700">01</span>
          <div><h2 className="text-sm font-semibold text-slate-900">Customer details</h2><p className="mt-1 text-xs text-slate-500">Who should the team contact about this enquiry?</p></div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">Customer name <span className="text-rose-500">*</span>
            <input className={inputClass} name="customerName" required autoComplete="name" placeholder="e.g. Aditi Sharma" defaultValue={values.customerName} aria-invalid={Boolean(state.fieldErrors?.customerName)} aria-describedby={describedBy("customerName")} />
            <FieldError id="customerName-error" message={state.fieldErrors?.customerName} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Company name
            <input className={inputClass} name="companyName" autoComplete="organization" placeholder="e.g. Bluebird Retail" defaultValue={values.companyName} aria-invalid={Boolean(state.fieldErrors?.companyName)} aria-describedby={describedBy("companyName")} />
            <FieldError id="companyName-error" message={state.fieldErrors?.companyName} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Phone
            <input className={inputClass} name="phone" type="tel" autoComplete="tel" placeholder="+91 98765 43210" defaultValue={values.phone} aria-invalid={Boolean(state.fieldErrors?.phone)} aria-describedby={describedBy("phone")} />
            <FieldError id="phone-error" message={state.fieldErrors?.phone} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Email
            <input className={inputClass} name="email" type="email" autoComplete="email" placeholder="name@company.com" defaultValue={values.email} aria-invalid={Boolean(state.fieldErrors?.email)} aria-describedby={describedBy("email")} />
            <FieldError id="email-error" message={state.fieldErrors?.email} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Lead source <span className="text-rose-500">*</span>
            <select className={selectClass} name="sourceLabel" required defaultValue={values.sourceLabel ?? ""} aria-invalid={Boolean(state.fieldErrors?.sourceLabel)} aria-describedby={describedBy("sourceLabel")}>
              <option value="" disabled>Select source</option>
              {values.sourceLabel && !leadOrigins.includes(values.sourceLabel as (typeof leadOrigins)[number]) && <option value={values.sourceLabel}>{values.sourceLabel}</option>}
              {leadOrigins.map((origin) => <option key={origin} value={origin}>{origin}</option>)}
            </select>
            <FieldError id="sourceLabel-error" message={state.fieldErrors?.sourceLabel} />
          </label>
          {editing && (
            <label className="block text-xs font-semibold text-slate-700">Lead status
              <select className={selectClass} name="statusCode" defaultValue={values.statusCode ?? "NEW"}>
                <option value="NEW">New</option>
                <option value="CONTACTED">Contacted</option>
                <option value="REQUIREMENT_RECEIVED">Requirement Received</option>
                <option value="SITE_SURVEY">Site Survey</option>
                <option value="QUOTATION_SENT">Quotation Sent</option>
                <option value="NEGOTIATION">Negotiation</option>
                {values.statusCode === "WON" && <option value="WON">Won</option>}
                <option value="LOST">Lost</option>
              </select>
            </label>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
        <div className="mb-5 flex items-start gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-sm font-bold text-amber-800">02</span>
          <div><h2 className="text-sm font-semibold text-slate-900">Signage requirements</h2><p className="mt-1 text-xs text-slate-500">Capture the board specification and installation needs.</p></div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-xs font-semibold text-slate-700">Board type <span className="text-rose-500">*</span>
            <select className={selectClass} name="boardType" required={!editing} defaultValue={values.boardType ?? "GLOW_SIGN_BOARD"} aria-invalid={Boolean(state.fieldErrors?.boardType)} aria-describedby={describedBy("boardType")}>
              {editing && <option value="">Not specified</option>}
              {boardTypes.map((board) => <option key={board.value} value={board.value}>{board.label}</option>)}
            </select>
            <FieldError id="boardType-error" message={state.fieldErrors?.boardType} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Installation environment <span className="text-rose-500">*</span>
            <select className={selectClass} name="installationEnvironment" required={!editing} defaultValue={values.installationEnvironment ?? "OUTDOOR"}>
              {editing && <option value="">Not specified</option>}
              <option value="OUTDOOR">Outdoor</option><option value="INDOOR">Indoor</option>
            </select>
          </label>
          <div className="md:col-span-2">
            <span className="block text-xs font-semibold text-slate-700">Board dimensions</span>
            <div className="mt-1.5 grid grid-cols-[1fr_1fr_100px] gap-2">
              <input className={`${inputClass} mt-0`} name="width" type="number" min="0.01" step="0.01" placeholder="Width" defaultValue={values.width} aria-label="Board width" aria-invalid={Boolean(state.fieldErrors?.width)} aria-describedby={describedBy("width")} />
              <input className={`${inputClass} mt-0`} name="height" type="number" min="0.01" step="0.01" placeholder="Height" defaultValue={values.height} aria-label="Board height" aria-invalid={Boolean(state.fieldErrors?.height)} aria-describedby={describedBy("width")} />
              <select className={`${selectClass} mt-0`} name="dimensionUnit" defaultValue={values.dimensionUnit ?? "CM"} aria-label="Dimension unit">
                {editing && <option value="">Not specified</option>}
                {dimensionUnits.map((unit) => <option key={unit.value} value={unit.value}>{unit.label}</option>)}
              </select>
            </div>
            <FieldError id="width-error" message={state.fieldErrors?.width} />
          </div>
          <label className="block text-xs font-semibold text-slate-700">Material requirements
            <input className={inputClass} name="materialRequirements" placeholder="e.g. Acrylic face, aluminium frame" defaultValue={values.materialRequirements} aria-invalid={Boolean(state.fieldErrors?.materialRequirements)} aria-describedby={describedBy("materialRequirements")} />
            <FieldError id="materialRequirements-error" message={state.fieldErrors?.materialRequirements} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Lighting type
            <input className={inputClass} name="lightingRequirements" placeholder="e.g. Warm white LEDs, front-lit" defaultValue={values.lightingRequirements} aria-invalid={Boolean(state.fieldErrors?.lightingRequirements)} aria-describedby={describedBy("lightingRequirements")} />
            <FieldError id="lightingRequirements-error" message={state.fieldErrors?.lightingRequirements} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Quantity <span className="text-rose-500">*</span>
            <input className={inputClass} name="quantity" type="number" min="1" step="1" required={!editing || Boolean(values.quantity)} defaultValue={values.quantity ?? "1"} aria-invalid={Boolean(state.fieldErrors?.quantity)} aria-describedby={describedBy("quantity")} />
            <FieldError id="quantity-error" message={state.fieldErrors?.quantity} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">Estimated order value <span className="font-normal text-slate-400">(INR)</span>
            <input className={inputClass} name="estimatedValue" type="number" min="0" step="0.01" placeholder="e.g. 45000" defaultValue={values.estimatedValue} aria-invalid={Boolean(state.fieldErrors?.estimatedValue)} aria-describedby={describedBy("estimatedValue")} />
            <FieldError id="estimatedValue-error" message={state.fieldErrors?.estimatedValue} />
          </label>
          <label className="block text-xs font-semibold text-slate-700 md:col-span-2">Installation location <span className="text-rose-500">*</span>
            <input className={inputClass} name="installationAddress" placeholder="Street, area, city, state" required={!editing} defaultValue={values.installationAddress} aria-invalid={Boolean(state.fieldErrors?.installationAddress)} aria-describedby={describedBy("installationAddress")} />
            <FieldError id="installationAddress-error" message={state.fieldErrors?.installationAddress} />
          </label>
          <label className="block text-xs font-semibold text-slate-700 md:col-span-2">Customer requirements <span className="text-rose-500">*</span>
            <textarea className={`${textareaClass} min-h-28 resize-y`} name="customerRequirements" required placeholder="Describe the sign, purpose, preferred finish, site constraints, and any other customer needs." defaultValue={values.customerRequirements} aria-invalid={Boolean(state.fieldErrors?.customerRequirements)} aria-describedby={describedBy("customerRequirements")} />
            <FieldError id="customerRequirements-error" message={state.fieldErrors?.customerRequirements} />
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] sm:p-6">
        <div className="mb-5 flex items-start gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-sky-50 text-sm font-bold text-sky-800">03</span>
          <div><h2 className="text-sm font-semibold text-slate-900">Next step</h2><p className="mt-1 text-xs text-slate-500">Set a reminder to keep the enquiry moving.</p></div>
        </div>
        <label className="block max-w-sm text-xs font-semibold text-slate-700">Follow-up date
          <input className={inputClass} name="followUpDate" type="date" aria-invalid={Boolean(state.fieldErrors?.followUpDate)} aria-describedby={describedBy("followUpDate")} />
          <FieldError id="followUpDate-error" message={state.fieldErrors?.followUpDate} />
        </label>
      </section>

      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500"><span className="text-rose-500">*</span> Required fields · Enquiries are saved to the CRM database.</p>
        <div className="flex items-center justify-end gap-3">
          <Link href="/leads" className="inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</Link>
          <SubmitButton editing={editing} />
        </div>
      </div>
    </form>
  );
}
