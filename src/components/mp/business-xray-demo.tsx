import { useState } from "react";
import { ArrowRight, Building2, ChartNoAxesCombined, Eye, X } from "lucide-react";

/** An in-page window into Aetheris business intelligence; no new-tab navigation. */
const REPORT_ORIGIN = "https://aetheris-research.lovable.app";
export const FICTIONAL_XRAY_REPORT_URL = REPORT_ORIGIN + "/xray?demo=true&embedded=true";
export const LIVE_XRAY_URL = REPORT_ORIGIN + "/xray?embedded=true";

export function BusinessXrayDemo() {
  const [view, setView] = useState<"fictional" | "real" | null>(null);
  const open = view !== null;

  return (
    <section id="business-xray-demo" className="border-t border-[color:var(--accent-border)] px-5 py-10 md:px-10 md:py-14" aria-labelledby="business-xray-demo-heading">
      <div className="grid min-w-0 gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
        <div className="min-w-0">
          <span className="ms-stencil-label">AETHERIS / BUSINESS + HUMAN CONTEXT</span>
          <h2 id="business-xray-demo-heading" className="ms-stencil-heading mt-5 max-w-2xl text-[clamp(30px,4vw,52px)] leading-[1.04]">
            See the business issues. Understand the person.
          </h2>
          <p className="mt-5 max-w-xl text-sm leading-7 text-fg-muted">
            Mindprint examines professional communication and decision signals.
            Business X-Ray examines public website evidence and reported operational friction.
            Use both to ask better questions about how a business works.
          </p>
          <p className="mt-5 font-mono text-xs uppercase tracking-[.1em] text-[#d9a17b]">
            Business friction + Human context = Predictable outcomes
          </p>
          <p className="mt-2 max-w-xl text-xs leading-6 text-fg-muted">
            Findings need verification. They are not guaranteed predictions.
          </p>
        </div>
        <div className="min-w-0 border border-[color:var(--accent-border)] bg-[#0e0d0d] p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="ms-stencil-label">BUSINESS X-RAY / TWO WAYS TO EXPLORE</span>
            <ChartNoAxesCombined className="size-6 text-[#d39266]" aria-hidden="true" />
          </div>
          <div className="mt-7 grid grid-cols-3 gap-2">
            {[["PEOPLE", "72"], ["PROCESS", "58"], ["SYSTEMS", "41"]].map(([label, value]) => (
              <div key={label} className="min-w-0 border border-[#584236] bg-[#171311] p-3 text-center">
                <strong className="block font-display text-[clamp(26px,3vw,43px)] leading-none text-white">{value}</strong>
                <span className="mt-2 block font-mono text-[9px] uppercase tracking-wider text-fg-muted">{label}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-5 text-fg-muted">
            Fictional examples, not real scan results or verified client metrics.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button type="button" aria-expanded={view === "fictional"} aria-controls="mindsteal-xray-viewer"
              onClick={() => setView(current => current === "fictional" ? null : "fictional")}
              className="ms-action ms-action-primary min-h-12 justify-center px-5 text-center">
              {view === "fictional" ? <X size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              {view === "fictional" ? "Close fictional report" : "View the fictional X-Ray report"}
            </button>
            <button type="button" aria-expanded={view === "real"} aria-controls="mindsteal-xray-viewer"
              onClick={() => setView(current => current === "real" ? null : "real")}
              className="ms-action min-h-12 justify-center px-5 text-center">
              Run a real Business X-Ray <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      {open && (
        <div id="mindsteal-xray-viewer" className="mt-8 min-w-0 border border-[#725037] bg-[#090909]" aria-label="In-page Business X-Ray report and assessment">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#47372c] p-4 sm:px-6">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-[#d9a17b]">
              <Building2 size={15} aria-hidden="true" /> Aetheris Business X-Ray / {view === "fictional" ? "Fictional report" : "Live assessment"}
            </div>
            <button type="button" onClick={() => setView(null)}
              className="ms-action px-3 py-2 text-xs" aria-label="Close Business X-Ray viewer">
              <X size={14} aria-hidden="true" /> Close
            </button>
          </div>
          <iframe
            key={view}
            src={view === "fictional" ? FICTIONAL_XRAY_REPORT_URL : LIVE_XRAY_URL}
            title={view === "fictional" ? "Fictional Aetheris Business X-Ray report" : "Complete Aetheris Business X-Ray"}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-forms allow-same-origin"
            className="block h-[760px] w-full border-0 bg-[#090909] sm:h-[940px]"
          />
          <p className="border-t border-[#47372c] px-4 py-3 text-xs leading-6 text-fg-muted sm:px-6">
            {view === "fictional"
              ? "This is a fictional illustration, not an analysis of a real company."
              : "Complete the business website scan and questions here. Your questionnaire answers remain within the X-Ray tool."}
          </p>
        </div>
      )}
    </section>
  );
}
