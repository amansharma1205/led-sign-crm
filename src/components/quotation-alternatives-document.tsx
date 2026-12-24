"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";

type Alternative = {
  id: string;
  number: string;
  label: string;
  total: number | null;
  taxRate: number | null;
  pending: string[];
  items: { description: string; amount: number }[];
};
export type QuotationAlternativesData = {
  customer: string;
  company: string;
  product: string;
  pitch: string;
  width: string;
  height: string;
  unit: string;
  area: string;
  alternatives: Alternative[];
};

const inr = (amount: number) => `₹${amount.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const fileName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "led-display-options";

export function QuotationAlternativesDocument({ data }: { data: QuotationAlternativesData }) {
  const documentRef = useRef<HTMLElement>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const label = `${data.product}-${data.alternatives.map((item) => item.number).join("-")}`;

  async function download(kind: "pdf" | "png") {
    const node = documentRef.current;
    if (!node) return;
    setError(""); setWorking(true);
    const oldWidth = node.style.width; const oldMaxWidth = node.style.maxWidth;
    try {
      if (document.fonts?.ready) await document.fonts.ready;
      node.style.width = "794px"; node.style.maxWidth = "none";
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const image = await toPng(node, { backgroundColor: "#ffffff", pixelRatio: 2, cacheBust: true });
      if (kind === "png") {
        const anchor = document.createElement("a"); anchor.href = image; anchor.download = `${fileName(label)}.png`; anchor.click();
      } else {
        const imageElement = new Image(); imageElement.src = image; await imageElement.decode();
        const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: [210, Math.max(100, imageElement.height / imageElement.width * 210)], compress: true });
        pdf.addImage(image, "PNG", 0, 0, 210, imageElement.height / imageElement.width * 210, undefined, "FAST");
        pdf.save(`${fileName(label)}.pdf`);
      }
    } catch { setError(`Could not export the ${kind.toUpperCase()} preview. Please try again.`); }
    finally { node.style.width = oldWidth; node.style.maxWidth = oldMaxWidth; setWorking(false); }
  }

  const descriptionByOption = new Map(data.alternatives.map((alternative) => [alternative.id, new Map(alternative.items.map((item) => [item.description, item.amount]))]));
  const descriptions = [...new Set(data.alternatives.flatMap((alternative) => alternative.items.map((item) => item.description)))];
  const rows = descriptions.length ? descriptions : ["LED display system", "Controller / processor", "Mounting structure and fabrication", "Electrical, cabling and installation", "Transportation and commissioning"];

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">Combined alternatives preview</h2><p className="mt-1 text-xs text-slate-500">Options stay as separate drafts in the CRM. Missing commercial figures remain pending.</p></div><div className="flex gap-2"><button type="button" disabled={working} onClick={() => download("pdf")} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Download PDF</button><button type="button" disabled={working} onClick={() => download("png")} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50">Download PNG</button></div></div>
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-100 p-3 sm:p-5">
      <article ref={documentRef} className="mx-auto w-full max-w-[794px] overflow-hidden bg-white px-8 py-8 text-slate-900 shadow-lg sm:px-10" style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
        <header className="-mx-8 -mt-8 bg-[#102a43] px-8 py-6 text-white sm:-mx-10 sm:px-10"><p className="text-[22px] font-black uppercase tracking-wide">{data.product || "Outdoor LED display"}</p><p className="mt-1 text-[11px] uppercase tracking-wide">Budgetary estimate · {data.width || "?"} × {data.height || "?"} {data.unit || "unit pending"} · {data.area ? `${data.area} sq. ${data.unit === "foot" ? "ft." : data.unit}` : "Area pending"}</p><p className="mt-3 text-xs text-slate-200">Prepared for {data.customer || "Customer details pending"}{data.company ? ` · ${data.company}` : ""}</p></header>
        <section className="pt-5"><h2 className="text-sm font-extrabold uppercase tracking-wide">Project options</h2><p className="mt-1 text-xs text-slate-500">Separate alternatives for the same screen requirement.</p><div className="mt-3 flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-5 text-center text-xs text-slate-500">Verified project photo not attached · Add an approved wall or pole reference image before sharing</div><div className="mt-4 grid gap-3 sm:grid-cols-2">{data.alternatives.map((alternative, index) => <section key={alternative.id} className="rounded-xl border border-slate-200 p-4"><p className="text-[11px] font-bold uppercase tracking-wide text-sky-800">{index === 0 ? "A" : "B"}. {alternative.label}</p><p className="mt-1 text-[10px] text-slate-500">Quotation {alternative.number}</p><div className="mt-4 rounded-lg bg-slate-100 px-3 py-3"><p className="text-[9px] font-semibold uppercase text-slate-600">Estimated total{alternative.taxRate === null ? " · GST pending" : ` incl. ${alternative.taxRate}% GST`}</p><p className="mt-1 text-xl font-extrabold text-emerald-800">{alternative.total === null ? "Price confirmation required" : inr(alternative.total)}</p></div>{alternative.pending.length > 0 && <p className="mt-2 text-[9px] leading-4 text-amber-800">Pending: {alternative.pending.join(", ")}</p>}</section>)}</div></section>
        <section className="pt-6"><h2 className="text-sm font-extrabold uppercase tracking-wide">Item-wise cost summary (₹)</h2><table className="mt-3 w-full table-fixed text-left text-[10px]"><thead><tr className="bg-slate-100"><th className="w-[52%] px-3 py-2">Description</th>{data.alternatives.map((item) => <th key={item.id} className="px-2 py-2 text-right">{item.label}</th>)}</tr></thead><tbody>{rows.map((description, index) => <tr key={description} className={index % 2 === 0 ? "bg-sky-50/70" : "bg-white"}><td className="px-3 py-2">{description}</td>{data.alternatives.map((item) => <td key={item.id} className="px-2 py-2 text-right font-semibold">{descriptionByOption.get(item.id)?.has(description) ? inr(descriptionByOption.get(item.id)!.get(description)!) : "Pending"}</td>)}</tr>)}</tbody></table></section>
        <footer className="mt-6 border-t border-slate-200 pt-3 text-[9px] leading-4 text-slate-500"><p><strong>Technical:</strong> {data.pitch ? `${data.pitch} pixel pitch` : "Pixel pitch as specified"} · Confirm structure, electrical load, access and site conditions before final pricing.</p><p className="mt-2">Budgetary estimate only. Final amounts remain subject to pending price and site confirmation.</p></footer>
      </article>
    </div>
  </div>;
}
