"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { analyzeReportSection, type SectionAnalysis } from "@/lib/mindprint/report-section-analysis";
import { SectionCustomVisual } from "@/components/mp/section-custom-visual";

type Mode = "text" | "simple" | "visual";
type Target = { section: HTMLElement; slot: HTMLDivElement; title: string; id: string };
const css = "@media screen {.ms-report-body section[data-read-mode='simple'] > :not(.report-section-tools),.ms-report-body section[data-read-mode='visual'] > :not(.report-section-tools) {display:none!important}.ms-report-body section[data-read-mode='simple'] > .report-section-tools,.ms-report-body section[data-read-mode='visual'] > .report-section-tools {display:block!important}} @media print {.report-section-tools{display:none!important}.ms-report-body section[data-read-mode] > *{display:revert!important}}";

/** Read the selected section, excluding the generated panels, to avoid
 * contaminating later clicks with text from the previous view. */
function inspect(section: HTMLElement, title: string): SectionAnalysis {
  const clone = section.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".report-section-tools, .no-print, .ms-report-heading, nav, button, svg, script, style").forEach(node => node.remove());
  const blocks = [...clone.querySelectorAll<HTMLElement>("p, li, blockquote, dd, dt, h3, h4, td, figcaption, pre")]
    .filter(node => !node.querySelector("p, li, blockquote, dd, dt, h3, h4, td, figcaption, pre"))
    .map(node => node.textContent?.trim() || "").filter(s => s.length >= 15);
  if (!blocks.length) blocks.push(...(clone.textContent || "").split(/[\n]+/).map(s => s.trim()).filter(s => s.length >= 15));
  const links = [...clone.querySelectorAll<HTMLAnchorElement>("a[href]")].map(a => a.href).filter(Boolean);
  return analyzeReportSection(title, blocks, links);
}
function SectionTools({ target }: { target: Target }) {
  const [mode, setMode] = useState<Mode>("text");
  const [analysis, setAnalysis] = useState<SectionAnalysis | null>(null);
  useEffect(() => {
    target.section.dataset.readMode = mode;
    return () => { delete target.section.dataset.readMode; };
  }, [target, mode]);
  const select = (next: Mode) => {
    if (next !== "text") setAnalysis(inspect(target.section, target.title));
    setMode(next);
  };
  return <>
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber/30 bg-amber/5 p-3" role="group" aria-label={"Reading views for " + target.title}>
      <span className="min-w-0 text-xs font-semibold text-white/80">{target.title}</span>
      <div className="flex flex-wrap gap-2">
        {([["text","Full text"],["simple","Easy read"],["visual","Chart view"]] as const).map(([key,label]) =>
          <button key={key} type="button" aria-pressed={mode===key} onClick={() => select(key)}
            className={"min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold " + (mode===key ? "border-amber bg-amber/20 text-amber" : "border-line bg-black/30 text-white hover:border-amber")}>{label}</button>)}
      </div>
    </div>
    {mode !== "text" && <div className="report-section-alternative no-print mb-4 rounded-xl border border-line bg-panel-2 p-4 sm:p-6" aria-live="polite">
      {mode === "simple" ? <>
        <h3 className="text-lg font-semibold text-white">Easy Read: {target.title}</h3>
        <p className="mt-2 text-xs leading-5 text-white/60">Simplified from the text in this section; estimated or uncertain claims remain labeled.</p>
        {analysis?.simple.length ? <ul className="mt-4 space-y-3">{analysis.simple.map((line,i) =>
          <li key={i} className="border-l-2 border-amber/60 pl-4 text-base leading-7 text-white/90">{line}</li>)}</ul>
          : <p className="mt-4 text-sm text-fg-muted">Not enough section text to simplify accurately.</p>}
        {!!analysis?.caveats.length && <div className="mt-4 rounded-lg border border-amber/30 bg-amber/5 p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-amber">What is not confirmed</h4>
          <ul className="mt-2 space-y-2">{analysis.caveats.map((line,i) => <li key={i} className="text-sm leading-6 text-white/75">{line}</li>)}</ul>
        </div>}
      </> : analysis && <SectionCustomVisual analysis={analysis}/>}
      <button type="button" className="mt-5 min-h-10 text-sm font-semibold text-amber underline underline-offset-4" onClick={() => select("text")}>Return to full section</button>
    </div>}
  </>;
}
function substantive(section: HTMLElement) {
  if (section.id === "mp-report-cover" || section.closest(".no-print")) return false;
  if (section.classList.contains("ms-report-section")) return true;
  const heading = section.querySelector(":scope > h2, :scope > .ms-report-heading h2, :scope > div.ms-report-heading h2");
  return !!heading && (section.textContent?.trim().length || 0) > 65;
}
export function ReportReadingTools({ refreshKey }: { refreshKey: string }) {
  const [targets, setTargets] = useState<Target[]>([]);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".ms-report-body");
    if (!root) return;
    const mounts: HTMLDivElement[] = [];
    const found = [...root.querySelectorAll<HTMLElement>("section")].filter(substantive);
    const next = found.map((section,i) => {
      const title = section.querySelector(".ms-report-heading h2, :scope > h2, :scope > h3")?.textContent?.trim()
        || section.getAttribute("aria-label") || "Report section " + (i+1);
      const slot = document.createElement("div");
      slot.className = "report-section-tools";
      section.prepend(slot);
      mounts.push(slot);
      return { section, slot, title, id: section.id || String(i) };
    });
    setTargets(next);
    return () => {
      setTargets([]);
      mounts.forEach(slot => { if (slot.parentElement) delete slot.parentElement.dataset.readMode; slot.remove(); });
    };
  }, [refreshKey]);
  return <>
    <style>{css}</style>
    {targets.map(target => createPortal(<SectionTools key={target.id} target={target} />, target.slot))}
  </>;
}
