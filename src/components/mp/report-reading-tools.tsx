"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Mindprint } from "@/lib/mindprint/types";

type Mode = "text" | "visual" | "simple";
type SectionTarget = { node: HTMLDivElement; heading: string; summary: string[]; categories: { name: string; count: number }[]; rivals: { name: string; url: string }[] };

const TITLES: Record<string, string[]> = {
  communication: ["communication", "language", "message"],
  decision: ["decision", "objection", "question"],
  trust: ["trust", "proof", "credibility"],
  leadership: ["leadership", "collaboration"],
  priorities: ["priorities", "strategic", "strategy", "focus"],
  risk: ["risk", "friction", "change", "contradiction"],
  attention: ["thinking", "attention", "mindset", "learning"],
  execution: ["execution", "implementation", "meeting"],
};
function compact(text: string, max = 220) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? clean.slice(0, max).replace(/\s+\S*$/, "") + "…" : clean;
}
export function evidenceCategoriesForSection(title: string, mp: Mindprint) {
  const lower = title.toLowerCase();
  const relevant = Object.entries(TITLES).filter(([, words]) => words.some(word => lower.includes(word))).map(([category]) => category);
  // A section may be generic (e.g. snapshot or casebook). Display actual
  // evidence distribution rather than inventing a percentage or diagnosis.
  const categories = relevant.length ? relevant : [...new Set(mp.evidence.map(item => item.category))];
  return categories.map(name => ({
    name, count: mp.evidence.filter(item => item.category === name).length,
  })).filter(item => item.count > 0).sort((a, b) => b.count - a.count).slice(0, 8);
}
function SectionControls({ target }: { target: SectionTarget }) {
  const [mode, setMode] = useState<Mode>("text");
  const host = target.node.parentElement;
  useEffect(() => {
    if (host) host.dataset.readMode = mode;
    return () => { if (host && host.dataset.readMode === mode) delete host.dataset.readMode; };
  }, [host, mode]);
  const options: { key: Mode; label: string }[] = [
    { key: "text", label: "Full text" },
    { key: "simple", label: "Easy read" },
    { key: "visual", label: "Chart view" },
  ];
  const max = Math.max(1, ...target.categories.map(row => row.count));
  return <>
    <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber/25 bg-amber/5 p-2.5" role="group" aria-label={`Reading options for ${target.heading}`}>
      <span className="min-w-0 text-xs font-medium text-white/80">{target.heading}</span>
      <div className="flex flex-wrap gap-2">
        {options.map(option => <button key={option.key} type="button" aria-pressed={mode === option.key}
          className={`min-h-10 rounded-md border px-3 py-2 text-xs font-semibold ${mode === option.key ? "border-amber bg-amber/20 text-amber" : "border-line bg-black/30 text-white hover:border-amber"}`}
          onClick={() => setMode(option.key)}>{option.label}</button>)}
      </div>
    </div>
    {mode !== "text" && <div className="report-section-alternative no-print mb-4 rounded-lg border border-line bg-panel-2 p-4">
      {mode === "simple" ? <>
        <h3 className="text-lg font-semibold text-white">Easy read: {target.heading}</h3>
        {target.summary.length ? <ul className="mt-3 space-y-3">{target.summary.map((line, i) =>
          <li key={i} className="border-l-2 border-amber/60 pl-3 text-sm leading-6 text-white/85">{line}</li>)}</ul>
          : <p className="mt-3 text-sm text-fg-muted">No source-backed section text is available to shorten.</p>}
        <button type="button" className="mt-4 text-sm font-semibold text-amber underline" onClick={() => setMode("text")}>Read the full explanation</button>
      </> : <>
        <h3 className="text-lg font-semibold text-white">Chart view: {target.heading}</h3>
        <p className="mt-1 mb-4 text-xs leading-5 text-fg-muted">Actual saved evidence record counts. Bar length is relative to the largest category shown, not a score or prediction.</p>
        {target.categories.length ? <div className="space-y-4">{target.categories.map(row => <div key={row.name}>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm"><span className="capitalize">{row.name}</span><span className="font-mono text-amber">{row.count} records</span></div>
          <div className="h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${row.name}: ${row.count} evidence records`}>
            <div className="h-full rounded-full bg-amber" style={{ width: `${row.count / max * 100}%` }} />
          </div>
        </div>)}</div> : <p className="text-sm text-fg-muted">No measurable evidence recorded for this section. A numerical chart would be misleading.</p>}
        {target.rivals.length > 0 && <div className="mt-5 border-t border-line pt-3">
          <h4 className="text-sm font-semibold">Source-backed competitors</h4>
          <div className="mt-2 flex flex-wrap gap-2">{target.rivals.map(rival => <a key={rival.name} href={rival.url} target="_blank" rel="noreferrer noopener" className="rounded border border-amber/40 px-3 py-2 text-xs text-amber underline">{rival.name}</a>)}</div>
        </div>}
        <button type="button" className="mt-5 text-sm font-semibold text-amber underline" onClick={() => setMode("text")}>Return to full text</button>
      </>}
    </div>}
  </>;
}

/** Works across Quick, Full and Intel, including shared and iframe reports.
 * Mounts a control in each substantive report section, rather than only in the
 * numbered ReportHeading component. DOM scanning reads existing report text;
 * it does not generate new claims or send data to a model. */
export function ReportReadingTools({ mp, refreshKey }: { mp: Mindprint; refreshKey: string }) {
  const [targets, setTargets] = useState<SectionTarget[]>([]);
  useEffect(() => {
    const root = document.querySelector(".ms-report-body");
    if (!root) return;
    const created: HTMLDivElement[] = [];
    const matches = Array.from(root.querySelectorAll<HTMLElement>("section")).filter(section =>
      section.classList.contains("ms-report-section") ||
      (!!section.querySelector(":scope > h2, :scope > h3, :scope > div > h2, :scope > div > h3") &&
        (section.textContent?.trim().length ?? 0) > 80));
    const next = matches.map(section => {
      const title = compact(section.querySelector("h2, h3")?.textContent || section.getAttribute("aria-label") || "Report section", 85);
      const paragraphs = Array.from(section.querySelectorAll<HTMLElement>("p, li"))
        .filter(element => element.closest(".ms-report-section") === section &&
          !element.closest(".no-print") && element.textContent?.trim())
        .map(element => compact(element.textContent || ""))
        .filter(text => text.length > 22);
      const unique = [...new Set(paragraphs)].slice(0, 4);
      const node = document.createElement("div");
      node.className = "report-section-tools";
      section.prepend(node);
      created.push(node);
      const isCompetition = /competitor|competition/i.test(title + " " + (section.id || ""));
      return {
        node, heading: title, summary: unique,
        categories: evidenceCategoriesForSection(title, mp),
        rivals: isCompetition ? (mp.competitiveLandscape?.competitors ?? []).map(r => ({ name: r.name, url: r.evidenceUrl })) : [],
      };
    });
    setTargets(next);
    return () => {
      setTargets([]);
      created.forEach(node => {
        if (node.parentElement) delete node.parentElement.dataset.readMode;
        node.remove();
      });
    };
  }, [mp, refreshKey]);
  return <>
    <style>{`
      @media screen {
        .ms-report-body section[data-read-mode="simple"] > :not(.report-section-tools),
        .ms-report-body section[data-read-mode="visual"] > :not(.report-section-tools) { display: none !important; }
        .ms-report-body section[data-read-mode="simple"] > .report-section-tools,
        .ms-report-body section[data-read-mode="visual"] > .report-section-tools { display: block !important; }
      }
      @media print {
        .report-section-tools { display: none !important; }
        .ms-report-body section[data-read-mode] > * { display: revert !important; }
      }
    `}</style>
    {targets.map((target, index) => createPortal(<SectionControls key={index} target={target} />, target.node))}
  </>;
}
