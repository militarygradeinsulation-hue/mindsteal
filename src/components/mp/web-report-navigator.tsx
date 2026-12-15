import { useEffect, useMemo, useState } from "react";
import { ArrowUp, BookOpen, ChevronDown, Search, X } from "lucide-react";

/** Navigate long web reports without changing print pagination, analytics,
 * protected report access, or any of the saved research evidence. */
export type ReportSectionLink = { id: string; title: string; group: "Overview" | "Forensics" | "Architecture" | "Strategy" | "Evidence" };
export const reportSectionLinks = (_intel: boolean, quick: boolean, hasDossier: boolean, hasEvidence: boolean): ReportSectionLink[] => {
  if (quick) return [
    { id: "mp-report-cover", title: "Cover & subject", group: "Overview" },
    { id: "mp-report-method", title: "Methodology", group: "Overview" },
    { id: "mp-report-quick", title: "Quick report", group: "Overview" },
    { id: "mp-report-footprint", title: "Research sources and pathways", group: "Evidence" },
    { id: "mp-report-triangulation", title: "Expanded evidence triangulation", group: "Forensics" },
  ];
  return [
    { id: "mp-report-cover", title: "Cover & subject", group: "Overview" },
    { id: "mp-report-quality", title: "Research coverage", group: "Overview" },
    { id: "mp-report-method", title: "Methodology", group: "Overview" },
    { id: "mp-report-snapshot", title: "Executive snapshot", group: "Overview" },
    ...(hasDossier ? [{ id: "mp-report-dossier", title: "Investigative dossier", group: "Overview" as const }] : []),
    { id: "mp-report-triangulation", title: "Expanded evidence triangulation", group: "Forensics" },
    { id: "mp-report-connection-views", title: "Brain and mind map", group: "Forensics" },
    { id: "mp-report-verified-research", title: "Source-linked research", group: "Evidence" },
    { id: "mp-report-casebook", title: "Forensic casebook", group: "Forensics" },
    { id: "mp-report-decision-lab", title: "Decision & evidence lab", group: "Forensics" },
    ...(hasEvidence ? [{ id: "mp-report-visuals", title: "Evidence visualization", group: "Forensics" as const }] : []),
    { id: "mp-report-communication", title: "Communication DNA", group: "Architecture" },
    { id: "mp-report-thinking", title: "Thinking architecture", group: "Architecture" },
    { id: "mp-report-decisions", title: "Decision architecture", group: "Architecture" },
    { id: "mp-report-trust", title: "Trust architecture", group: "Architecture" },
    { id: "mp-report-ledger", title: "Evidence ledger", group: "Evidence" },
    { id: "mp-report-why", title: "Why Me / Why Them / Why Now", group: "Strategy" },
    { id: "mp-report-meeting", title: "Meeting strategy", group: "Strategy" },
    { id: "mp-report-questions", title: "Questions & objections", group: "Strategy" },
    { id: "mp-report-messages", title: "Message strategy", group: "Strategy" },
    { id: "mp-report-methodology", title: "Confidence & methodology", group: "Evidence" },
    ...[
      { id: "mp-report-language", title: "Language fingerprint", group: "Architecture" as const },
      { id: "mp-report-priorities", title: "Priorities", group: "Architecture" as const },
      { id: "mp-report-friction", title: "Friction & differences", group: "Forensics" as const },
      { id: "mp-report-risk", title: "Risk & change", group: "Forensics" as const },
      { id: "mp-report-leadership", title: "Leadership & collaboration", group: "Architecture" as const },
      { id: "mp-report-contradictions", title: "Contradictions & alternatives", group: "Forensics" as const },
      { id: "mp-report-proof", title: "Proof preferences", group: "Evidence" as const },
    ],
    { id: "mp-report-appendix", title: "Evidence appendix", group: "Evidence" },
  ] as ReportSectionLink[];
};

export function WebReportNavigator({
  intel, quick, hasDossier, hasEvidence,
}: {
  intel: boolean; quick: boolean; hasDossier: boolean; hasEvidence: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState("mp-report-cover");
  const allSections = useMemo(() => [{ id: "mp-report-style", title: "Documented professional patterns", group: "Overview" as const }, ...reportSectionLinks(intel, quick, hasDossier, hasEvidence)], [intel, quick, hasDossier, hasEvidence]);
  const [sections, setSections] = useState<ReportSectionLink[]>([]);
  useEffect(() => { const refresh = () => setSections(allSections.filter(s => { const node = document.getElementById(s.id); return !!node && !!node.textContent?.trim(); })); refresh(); const body = document.querySelector(".ms-report-body"); if (!body) return; const observer = new MutationObserver(refresh); observer.observe(body, { childList: true, subtree: true }); return () => observer.disconnect(); }, [allSections]);
  const filtered = sections.filter(item =>
    (item.title + " " + item.group).toLowerCase().includes(query.trim().toLowerCase())
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const body = document.querySelector<HTMLElement>(".ms-report-body");
      if (!body) return;
      const rect = body.getBoundingClientRect();
      const available = Math.max(1, body.scrollHeight - window.innerHeight);
      setProgress(Math.min(100, Math.max(0, Math.round((-rect.top / available) * 100))));
      const visible = sections.map(s => document.getElementById(s.id))
        .filter((x): x is HTMLElement => !!x)
        .filter(node => node.getBoundingClientRect().top <= 175);
      if (visible.length) setActive(visible[visible.length - 1].id);
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [sections]);
  const jump = (id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    setActive(id);
    setOpen(false);
  };
  const current = sections.find(s => s.id === active)?.title || "Report sections";
  return <nav className="no-print relative z-20 mx-auto w-full max-w-5xl px-4 pt-4 md:px-6" aria-label="Report section navigation">
    <div className="overflow-hidden border border-[#8b5634] bg-[#160f0b] shadow-lg">
      <div className="flex min-w-0 flex-wrap items-center gap-2 p-2 sm:flex-nowrap">
        <button type="button" aria-expanded={open} aria-controls="mp-web-report-sections"
          onClick={() => setOpen(value => !value)}
          className="inline-flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 text-left font-mono text-xs text-[#f0d3b6] hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber">
          <BookOpen className="h-4 w-4 shrink-0 text-amber" aria-hidden="true" />
          <span className="truncate">Explore report <span className="hidden sm:inline text-white/60">· {current}</span></span>
          <span className="ml-auto shrink-0 text-[10px] text-white/60">{sections.length} sections</span>
          <ChevronDown className={"h-4 w-4 shrink-0 transition-transform " + (open ? "rotate-180" : "")} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => jump("mp-report-appendix")} disabled={!sections.some(s => s.id === "mp-report-appendix")}
          className="min-h-11 border border-[#8b5634] px-3 font-mono text-[11px] text-white hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40">
          Sources
        </button>
        <button type="button" onClick={() => jump("mp-report-cover")}
          className="inline-flex min-h-11 items-center gap-1 border border-[#8b5634] px-3 font-mono text-[11px] text-white hover:bg-white/5"
          title="Back to report beginning"><ArrowUp className="h-4 w-4" aria-hidden="true" /> Top</button>
      </div>
      <div className="h-1 bg-[#33251c]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Report reading progress">
        <div className="h-full bg-[#d9a16c] transition-[width] duration-150" style={{ width: progress + "%" }} />
      </div>
      {open && <div id="mp-web-report-sections" className="border-t border-[#8b5634] p-3">
        <label className="flex min-h-11 items-center gap-2 border border-[#71503c] bg-black/40 px-3">
          <Search className="h-4 w-4 shrink-0 text-[#d9a16c]" aria-hidden="true" />
          <span className="sr-only">Search report sections</span>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Find a section: education, trust, sources…" autoFocus
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white outline-none placeholder:text-white/45" />
          {query && <button type="button" aria-label="Clear section search" onClick={() => setQuery("")}><X className="h-4 w-4" /></button>}
        </label>
        <div className="mt-3 grid max-h-[min(55vh,440px)] grid-cols-1 gap-1 overflow-y-auto overscroll-contain sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(item => <button key={item.id} type="button" onClick={() => jump(item.id)}
            aria-current={active === item.id ? "location" : undefined}
            className={"flex min-h-10 items-start gap-2 border px-3 py-2 text-left text-xs hover:bg-[#332116] " +
              (active === item.id ? "border-[#d9a16c] bg-[#291b13] text-white" : "border-transparent text-white/75")}>
            <span className="w-16 shrink-0 font-mono text-[10px] uppercase text-[#d9a16c]">{item.group}</span>
            <span>{item.title}</span>
          </button>)}
          {!filtered.length && <p className="col-span-full py-4 text-center text-xs text-white/60">No section matches that search.</p>}
        </div>
      </div>}
    </div>
  </nav>;
}
