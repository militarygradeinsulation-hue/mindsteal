import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import type { Mindprint, ReportVersion } from "@/lib/mindprint/types";
import type { ReportShare } from "@/lib/mindprint/report-share-policy";
import { copyReportLink, sharedReportUrl } from "@/lib/mindprint/share-clipboard";
import { createIntelReportLink, listIntelReportLinks, revokeIntelReportLink } from "@/lib/mindprint/report-share.functions";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Printer, ArrowLeft, Volume2, Pause, Play, Square, RefreshCw, FileQuestion, Download, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ExplainProvider, ConfidenceBadge, EvidenceCard, btnGhost, btnPrimary } from "@/components/mp/kit";
import * as M from "@/components/mp/modules";
import { DossierView } from "@/components/mp/dossier-view";
import { normalizeLinkedIn } from "@/lib/mindprint/public-report";
import { CompetitiveLandscapePanel } from "@/components/mp/competitive-landscape-panel";
import { BrainConnectionPathPanel } from "@/components/mp/brain-connection-path-panel";
import { ThinkingGraphPanel } from "@/components/mp/thinking-graph-panel";
import { ForensicCasebookPanel } from "@/components/mp/forensic-casebook-panel";
import { DecisionEvidenceLabPanel } from "@/components/mp/decision-evidence-lab-panel";
import { MeetingBrief } from "@/components/mp/brief";
import { QuickReportBody } from "@/components/mp/quick-report";
import { ThinkingWhySourceReport } from "@/components/mp/thinking-why-source-report";
import { ReportAssistant } from "@/components/mp/report-assistant";
import { ShareToLinkedIn } from "@/components/mp/linkedin-actions";
import { AnalysisPipelinePage } from "@/components/mp/analysis-pipeline-page";
import { ResearchReadinessPanel } from "@/components/mp/research-readiness-panel";
import { WebReportNavigator } from "@/components/mp/web-report-navigator";
import { EvidenceTriangulationPanel } from "@/components/mp/evidence-triangulation-panel";
import { ResearchFootprintPanel } from "@/components/mp/research-footprint-panel";
import { SubjectAvatar, PhotoCredit } from "@/components/mp/avatar";
import { reportFormat, type ReportFormat } from "@/lib/mindprint/reports";
import { vaultAskReportUrl } from "@/lib/mindprint/report-chat-context";
import { saveVault } from "@/lib/mindprint/vault.functions";
import { checkUnlocked } from "@/lib/gate.functions";
import ChartRadarDither from "@/components/ui/chart-radar-dither";
import DitherDonutChart, { type Plan } from "@/components/ui/dither-donut-chart";
import { MINDPRINT_CHART_COLORS } from "@/lib/mindprint/design";
import { buildModel } from "@/lib/mindprint/model";
import { withRecoveredProfessionalFacts } from "@/lib/mindprint/dossier-recovery";
import { VARIANTS, generateVariant, predictQuestions, whyEngine } from "@/lib/mindprint/generators";
import { SOURCE_LABEL } from "@/lib/mindprint/adapters";
import { SCORING } from "@/lib/mindprint/scoring";
import { getState, hydrateStore, useStore } from "@/lib/mindprint/store";
import { useReportRegeneration } from "@/lib/mindprint/use-report-regeneration";
import { cn, printPage, autoPrint } from "@/lib/utils";
import { isInstalledApp, reportPrintUrl, reportBlocksFromElement, saveReportPdf } from "@/lib/mindprint/report-mobile-export";

export const Route = createFileRoute("/reports/$id")({
  beforeLoad: async ({ location }) => {
    const { unlocked } = await checkUnlocked();
    if (!unlocked) throw redirect({ to: "/unlock", search: { next: location.href } });
  },
  head: () => ({
    meta: [
      { title: "MINDPRINT Intelligence Report" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "description", content: "Print-ready Aetheris MINDPRINT Intelligence Report." },
      { property: "og:title", content: "MINDPRINT Intelligence Report" },
      { property: "og:description", content: "Executive snapshot, behavioral architecture, strategy and evidence appendix." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Report,
});

const SECTION_CATEGORIES: Record<string, string[]> = {
  "01": ["communication", "decision", "trust", "strategic thinking"],
  "02": ["communication", "language"],
  "03": ["strategic thinking", "attention", "learning"],
  "04": ["decision", "risk"],
  "05": ["trust", "relationship style"],
  "06": ["communication", "decision", "trust", "risk", "leadership", "priorities"],
  "07": ["priorities", "strategic thinking", "buying signals"],
  "08": ["communication", "decision", "trust"],
  "09": ["decision", "buying signals"],
  "10": ["communication", "language"],
  "11": ["communication", "decision", "trust", "risk"],
  "12": ["communication", "decision", "trust"],
  "12a": ["communication", "language"],
  "12b": ["priorities", "attention"],
  "12c": ["risk", "relationship style"],
  "12d": ["risk", "change orientation", "execution"],
  "12e": ["leadership", "execution"],
  "12f": ["communication", "decision"],
  "12g": ["trust", "buying signals"],
};
function ReportHeading({ n, t, active, paused, onListen, mp }: { n: string; t: string; active: boolean; paused: boolean; onListen: (section: HTMLElement, key: string) => void; mp: Mindprint }) {
  const [view, setView] = useState<"text" | "visual" | "simple">("text");
  const heading = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const section = heading.current?.closest("section");
    if (!section) return;
    section.dataset.reportView = view;
    return () => { if (section.dataset.reportView === view) delete section.dataset.reportView; };
  }, [view]);
  const relevant = SECTION_CATEGORIES[n] || (n === "00c" ? ["strategic thinking", "buying signals"] : n === "00r" ? [] : []);
  const counts = relevant.map(category => ({
    category,
    records: mp.evidence.filter(e => e.category === category),
  })).filter(item => item.records.length > 0).sort((a, b) => b.records.length - a.records.length);
  const max = Math.max(1, ...counts.map(item => item.records.length));
  const evidence = counts.flatMap(item => item.records);
  const distinct = [...new Map(evidence.map(e => [e.normalizedSignal || e.rawExcerpt, e])).values()]
    .sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  const controls = [
    { key: "text" as const, label: "Full text" },
    { key: "visual" as const, label: "Visual" },
    { key: "simple" as const, label: "Easy read" },
  ];
  return <>
    <div ref={heading} className="ms-report-heading mb-4 mt-2 flex flex-wrap items-center gap-3 border-b border-line-strong pb-2">
      <span className="font-mono text-xs text-amber">{n}</span>
      <h2 className="min-w-0 flex-1 font-display text-2xl font-light">{t}</h2>
      <div className="no-print flex flex-wrap gap-1.5" role="group" aria-label={`Choose how to view ${t}`}>
        {controls.map(option => <button key={option.key} type="button" aria-pressed={view === option.key}
          className={`rounded border px-2.5 py-1.5 text-xs font-semibold ${view === option.key ? "border-amber bg-amber/10 text-amber" : "border-line text-fg-muted hover:border-amber/50"}`}
          onClick={() => setView(option.key)}>{option.label}</button>)}
      </div>
      <Button type="button" size="sm" variant="outline" className="no-print shrink-0" aria-label={`${active ? paused ? "Resume" : "Pause" : "Listen to"} ${t}`} title={`${active ? paused ? "Resume" : "Pause" : "Listen to"} ${t}`} onClick={(event) => {
        const section = event.currentTarget.closest("section");
        if (section) onListen(section, n);
      }}>
        {active ? paused ? <Play /> : <Pause /> : <Volume2 />}
        {active ? paused ? "Resume" : "Pause" : "Listen"}
      </Button>
    </div>
    {view !== "text" && <div className="ms-section-alternative rounded-lg border border-line bg-panel p-4 sm:p-5">
      {view === "visual" ? <>
        <h3 className="text-base font-semibold">Evidence coverage · {t}</h3>
        <p className="mb-5 mt-1 text-xs leading-5 text-fg-muted">Bars show sourced record counts in related categories. They do not measure personality traits, financial impact or accuracy.</p>
        {counts.length ? <div className="space-y-4">{counts.map(item => <div key={item.category}>
          <div className="mb-1.5 flex justify-between gap-3 text-sm"><span className="capitalize">{item.category}</span><span className="font-mono text-amber">{item.records.length} records</span></div>
          <div className="h-3 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber" style={{width: `${item.records.length / max * 100}%`}} /></div>
        </div>)}</div> : <p className="text-sm text-fg-muted">No attributable evidence has been recorded for this section. A meaningful numerical chart is not available.</p>}
        <p className="mt-5 text-xs text-fg-muted">Use Full text to inspect the report's complete explanation and citations.</p>
      </> : <>
        <h3 className="text-base font-semibold">Easy-read summary · {t}</h3>
        <p className="mt-2 text-sm text-fg-muted">{evidence.length} supporting records in {counts.length} relevant categories.</p>
        {distinct.length ? <ul className="mt-4 space-y-3">{distinct.map(item => <li key={item.id} className="border-l-2 border-amber/50 pl-3">
          <p className="text-sm leading-6">{(item.normalizedSignal || item.rawExcerpt).slice(0, 250)}</p>
          <p className="mt-1 text-xs text-fg-muted">{item.sourceName} · Evidence confidence {Math.round(item.confidence)}/100</p>
        </li>)}</ul> : <p className="mt-3 text-sm text-fg-muted">There is not enough relevant source evidence to summarize this section reliably.</p>}
        <button type="button" className="mt-5 text-sm font-semibold text-amber underline underline-offset-4" onClick={() => setView("text")}>Read full section and sources</button>
      </>}
    </div>}
    <style>{`@media screen { section[data-report-view="visual"] > :not(.ms-report-heading):not(.ms-section-alternative), section[data-report-view="simple"] > :not(.ms-report-heading):not(.ms-section-alternative) { display: none !important; } }`}</style>
  </>;
}

/** Disclosures live throughout nested report components. Open every one before
 * reading/printing the Intel Report; do not change interaction in normal reports. */
function IntelDetailsExpander() {
  useEffect(() => {
    const expand = () => document.querySelectorAll<HTMLDetailsElement>(".ms-intel-report .ms-report-body details").forEach(node => { node.open = true; });
    expand();
    const observer = new MutationObserver(() => expand());
    const root = document.querySelector(".ms-intel-report .ms-report-body");
    if (root) observer.observe(root, { childList: true, subtree: true });
    window.addEventListener("beforeprint", expand);
    return () => { observer.disconnect(); window.removeEventListener("beforeprint", expand); };
  }, []);
  return null;
}

function speechParts(text: string) {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];
  const parts: string[] = [];
  for (const sentence of sentences) {
    const words = sentence.trim().split(/\s+/);
    let chunk = "";
    for (const word of words) {
      if (chunk && `${chunk} ${word}`.length > 200) { parts.push(chunk); chunk = ""; }
      chunk = chunk ? `${chunk} ${word}` : word;
    }
    if (chunk) parts.push(chunk);
  }
  return parts;
}

function Report() {
  const { id } = Route.useParams();
  return <ReportDocument id={id} />;
}

/** Reuses exactly the same Intel presentation, but has NO private shell,
 * no gate unlock, no assistant, no report list or editing actions. */
export function SharedIntelReport({ report, mp, format = "intel", onBrandTap, ownerMarked = false }: { report: ReportVersion; mp: Mindprint; format?: ReportFormat; onBrandTap?: () => void; ownerMarked?: boolean }) {
  return <ReportDocument id={report.id} shared={{ report: { ...report, format }, mp }} onBrandTap={onBrandTap} ownerMarked={ownerMarked} />;
}

function ReportDocument({ id, shared, onBrandTap, ownerMarked = false }: { id: string; shared?: { report: ReportVersion; mp: Mindprint }; onBrandTap?: () => void; ownerMarked?: boolean }) {
  useEffect(() => { if (!shared) hydrateStore(); }, [shared]);
  const { regenerating, regenerate } = useReportRegeneration();
  const [reading, setReading] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [askSyncing, setAskSyncing] = useState(false);
  const askOpening = useRef(false);
  const autoAskId = useRef<string | null>(null);
  const session = useRef(0);
  const [pdfSaving, setPdfSaving] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareDays, setShareDays] = useState(7);
  const [cloudShares, setCloudShares] = useState<ReportShare[]>([]);
  const [manualShareUrl, setManualShareUrl] = useState("");
  const [linksLoading, setLinksLoading] = useState(false);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(true);
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => { setEmbedded(new URLSearchParams(window.location.search).get("embedded") === "1"); }, []);
  const [showDetailed, setShowDetailed] = useState(false);
  const [connectionView, setConnectionView] = useState<"mindmap" | "brain">("mindmap");
  const installed = typeof window !== "undefined" && isInstalledApp();
  const saveReadingPdf = async () => {
    if (pdfSaving) return;
    const report = document.querySelector<HTMLElement>(".ms-report-body");
    if (!report) { toast.error("Report content is not ready yet."); return; }
    const reportBlocks = reportBlocksFromElement(report);
    if (!reportBlocks.length) { toast.error("Report content is empty."); return; }
    setPdfSaving(true);
    try {
      const result = await saveReportPdf(reportBlocks, mp?.subject.name ?? "Report");
      if (result === "downloaded") toast.success("PDF download started. Check Files or Downloads.");
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Could not save PDF. Try Open Print View.");
    } finally { setPdfSaving(false); }
  };
  /** The screenshot-style/native PDF must be produced by the browser print
   * renderer. The lightweight reading PDF loses all SVG charts and panels. */
  const saveVisualPdf = () => {
    document.querySelectorAll<HTMLDetailsElement>(".ms-intel-report .ms-report-body details")
      .forEach(node => { node.open = true; });
    // Installed iOS PWAs are inconsistent about window.print(). Open a fresh
    // printable route from the actual tap, before the browser blocks popups.
    if (installed) {
      const opened = window.open(reportPrintUrl(window.location.href), "_blank", "noopener,noreferrer");
      if (!opened) toast.info("Open Browser Print View, then use Share / Print to save the visual PDF.");
      return;
    }
    // Let charts and expanded details finish layout before invoking the native
    // print-to-PDF renderer, which retains SVG, borders and semantic page styles.
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => printPage()));
  };
  useEffect(() => () => { session.current += 1; window.speechSynthesis?.cancel(); }, [id]);
  const stop = () => { session.current += 1; window.speechSynthesis?.cancel(); setReading(null); setPaused(false); };
  const listen = (section: HTMLElement, key: string) => {
    if (!("speechSynthesis" in window)) { toast.error("Read aloud is not available in this browser."); return; }
    const synth = window.speechSynthesis;
    if (reading === key) {
      if (paused) { synth.resume(); setPaused(false); }
      else { synth.pause(); setPaused(true); }
      return;
    }
    session.current += 1;
    synth.cancel();
    const copy = section.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("button, .no-print, svg, script, style").forEach((element) => element.remove());
    const title = copy.querySelector("h2")?.textContent ?? "";
    copy.querySelector("h2")?.remove();
    const parts = speechParts(`${title}. ${copy.textContent ?? ""}`);
    if (!parts.length) { toast.error("There is no text to read in this section."); setReading(null); return; }
    setReading(key);
    setPaused(false);
    const currentSession = session.current;
    let index = 0;
    const next = () => {
      if (currentSession !== session.current) return;
      if (index >= parts.length) { setReading(null); setPaused(false); return; }
      const utterance = new SpeechSynthesisUtterance(parts[index++]);
      utterance.onend = next;
      utterance.onerror = (event) => {
        if (currentSession !== session.current) return;
        if (event.error !== "canceled" && event.error !== "interrupted") toast.error("Could not read this section aloud.");
        setReading(null); setPaused(false);
      };
      synth.speak(utterance);
    };
    next();
  };
  const [ownerView, setOwnerView] = useState<ReportFormat | null>(null);
  const localReport = useStore((s) => s.reports.find((r) => r.id === id));
  const localMp = useStore((s) => s.mindprints.find((m) => m.id === localReport?.mindprintId));
  const baseReport = shared?.report ?? localReport;
  const rep = baseReport && !shared && ownerView ? { ...baseReport, format: ownerView } : baseReport;
  const savedMp = shared?.mp ?? localMp;
  const mp = useMemo(() => savedMp ? withRecoveredProfessionalFacts(savedMp) : undefined, [savedMp]);
  const about = useStore((s) => s.settings.aboutMe);
  const userName = useStore((s) => s.settings.userName);
  const currentShares = useStore((state) => state.shares);
  // Never invoke print while the installed app is still hydrating the report.
  // This includes the complete Intel appendix and print-only chart data.
  const autoPrintStarted = useRef(false);
  useEffect(() => {
    if (!rep || !mp || autoPrintStarted.current || typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("print") !== "1") return;
    autoPrintStarted.current = true;
    const timer = window.setTimeout(() => autoPrint(), 550);
    return () => window.clearTimeout(timer);
  }, [rep, mp]);

  // Report evidence lives in the access-code owner's vault. Flush the latest
  // version before opening the assistant so it cannot answer from stale data.
  const openAskReport = useCallback(async () => {
    if (askOpening.current) return;
    askOpening.current = true;
    setAskSyncing(true);
    try {
      const result = await saveVault({ data: { state: getState() } });
      if (!result.ok) throw new Error("Workspace access expired.");
      setAskOpen(true);
    } catch {
      toast.error("Could not sync this report for the assistant. Check your access code and try again.");
    } finally {
      askOpening.current = false;
      setAskSyncing(false);
    }
  }, []);
  // A link printed inside the PDF reopens the same report and its chat.
  useEffect(() => {
    if (shared || !rep || !mp || autoAskId.current === id || typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("ask") !== "1") return;
    autoAskId.current = id;
    void openAskReport();
  }, [id, rep, mp, openAskReport, shared]);
  const m = useMemo(() => (mp ? buildModel(mp) : null), [mp]);
  // Existing saved reports retain their original record/version IDs. This
  // renderer applies the current Aetheris visual system when they are opened.
  const evidenceMix = useMemo<Plan[]>(() => {
    if (!mp) return [];
    const counts = new Map<string, number>();
    for (const e of mp.evidence) counts.set(e.category, (counts.get(e.category) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([name, base], index) => ({
        name: name.replace(/\b\w/g, (l) => l.toUpperCase()),
        base,
        color: MINDPRINT_CHART_COLORS[index % MINDPRINT_CHART_COLORS.length],
      }));
  }, [mp]);

  if (!rep || !mp || !m) return <div className="p-10 text-center">Report not found or still loading. <Link to="/reports" className="text-amber underline">Reports</Link></div>;
  const why = whyEngine(m, mp, shared ? "" : (mp.aboutMe ?? about));
  const msg = generateVariant(VARIANTS[4], "We helped a comparable team get a measurable result. Would you be open to a short call?", m, mp);
  const quick = reportFormat(rep) === "quick";
  const intel = reportFormat(rep) === "intel";
  const canShareReport = !shared && !!baseReport && reportFormat(baseReport) === "intel";
  const issueShare = async () => {
    if (shareBusy || !rep || !mp || !canShareReport) return;
    setShareBusy(true);
    try {
      // Ensure the report exists on the owner's cloud vault before issuing
      // the capability link. The server independently verifies ownership.
      const synced = await saveVault({ data: { state: getState() } });
      if (!synced.ok) throw new Error("Could not save your report to the cloud.");
      const link = await createIntelReportLink({ data: { reportId: rep.id, days: shareDays } });
      const shareUrl = sharedReportUrl(window.location.origin, link.token);
      // Reflect the server-side share into the local store, preventing the
      // ordinary debounced vault sync from inadvertently dropping this link.
      const { setState } = await import("@/lib/mindprint/store");
      setState(state => ({ ...state, shares: [...state.shares, link] }));
      setCloudShares(current => [link, ...current.filter(item => item.id !== link.id)]);
      setManualShareUrl(shareUrl);
      // Programmatic copying after an async network call may lose the browser's
      // user gesture. Keep a visible, selectable URL and an explicit Copy button.
      const copied = await copyReportLink(shareUrl);
      toast.success(copied ? "Report link created and copied" : "Report link created", {
        description: copied ? "You can copy it again below at any time." : "Tap Copy Link below, or select the URL manually.",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create report link.");
    } finally { setShareBusy(false); }
  };
  const copyVisibleShareUrl = async () => {
    if (!manualShareUrl) return;
    if (await copyReportLink(manualShareUrl)) toast.success("Report link copied");
    else toast.info("Select the visible link and choose Copy. Clipboard access is blocked in this browser.");
  };
  const copyExistingShare = async (token: string) => {
    const url = sharedReportUrl(window.location.origin, token);
    setManualShareUrl(url);
    if (await copyReportLink(url)) toast.success("Report link copied");
    else toast.info("Select the visible link and choose Copy. Clipboard access is blocked in this browser.");
  };
  const refreshSavedLinks = async () => {
    if (linksLoading || shared) return;
    setLinksLoading(true);
    try {
      const links = await listIntelReportLinks({ data: { reportId: id } });
      setCloudShares(links);
    } catch { toast.error("Could not load saved report links. Your existing links have not been deleted."); }
    finally { setLinksLoading(false); }
  };
  const revokeShare = async (shareId: string) => {
    setShareBusy(true);
    try {
      const result = await revokeIntelReportLink({ data: { id: shareId } });
      if (!result.ok) throw new Error("Link could not be found.");
      const at = new Date().toISOString();
      const { setState } = await import("@/lib/mindprint/store");
      setState(state => ({ ...state, shares: state.shares.map(s => s.id === shareId ? { ...s, revokedAt: at, updatedAt: at } : s) }));
      setCloudShares(current => current.map(s => s.id === shareId ? { ...s, revokedAt: at } : s));
      toast.success("Access revoked");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not revoke access."); }
    finally { setShareBusy(false); }
  };
  const reportShares = [...cloudShares.filter(s => s.reportId === id), ...currentShares.filter(s => s.reportId === id && !cloudShares.some(saved => saved.id === s.id))]
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const H = ({ n, t }: { n: string; t: string }) => <ReportHeading n={n} t={t} active={reading === n} paused={paused} onListen={listen} mp={mp} />;

  return (
    <ExplainProvider expanded={intel}>
      <div className={cn("ms-report min-h-screen bg-black text-white", intel ? "ms-intel-report" : quick ? "ms-quick-report" : "ms-full-report")}>
        {shared ? <div className="ms-report-toolbar no-print flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-3"><span className="font-mono text-xs text-amber">MINDPRINT / SHARED INTEL REPORT · READ ONLY</span><button type="button" className={btnPrimary} onClick={saveVisualPdf}><Printer className="h-4 w-4"/>Print / Save PDF</button></div> : <div className={cn("ms-report-toolbar no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-panel px-4 py-3 md:px-6", embedded && "hidden")}> 
          <div className="flex w-full flex-wrap items-center gap-2">
            <Link to="/mindprints/$id" params={{ id: mp.id }} className={cn(btnGhost, "min-h-10 shrink-0 border border-amber/60 px-3 text-amber")} aria-label={`Back to ${mp.subject.name}'s Mindprint dashboard`}>
              <ArrowLeft className="h-4 w-4" /><span className="hidden sm:inline">Person Dashboard</span><span className="sm:hidden">Dashboard</span>
            </Link>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" role="group" aria-label="Report views">
              {(["quick", "full", "intel"] as const).map(view => <button key={view} type="button"
                onClick={() => { setOwnerView(view); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                aria-pressed={reportFormat(rep) === view}
                className={cn("min-h-10 border px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wide",
                  reportFormat(rep) === view ? "border-[#e1a16f] bg-[#e1a16f] text-black" : "border-[#8b5026] bg-panel text-white")}>
                {view === "quick" ? "Quick" : view === "full" ? "Full" : "Intel"} Report
              </button>)}
            </div>
            <button type="button" className={cn(btnGhost, "shrink-0 px-3")} onClick={() => setToolbarCollapsed(value => !value)}
              aria-expanded={!toolbarCollapsed} aria-controls="report-toolbar-actions"
              aria-label={toolbarCollapsed ? "Show report controls" : "Minimize report controls"}
              title={toolbarCollapsed ? "Show report controls" : "Minimize report controls"}>
              {toolbarCollapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              <span className="hidden sm:inline">{toolbarCollapsed ? "Controls" : "Minimize"}</span>
            </button>
          </div>
          {!toolbarCollapsed && <div id="report-toolbar-actions" className="flex w-full flex-wrap items-center gap-2 border-t border-line pt-2">
          <Link to="/reports" className={btnGhost}><ArrowLeft className="h-4 w-4" />All Reports</Link>
          {reading && <Button type="button" variant="outline" size="sm" onClick={stop} aria-label="Stop reading" title="Stop reading"><Square /> Stop</Button>}
          <span className="ml-auto hidden font-mono text-xs text-amber sm:inline">MINDPRINT / STENCIL REPORT</span>
          <button type="button" className={btnGhost} disabled={!!regenerating} aria-busy={regenerating === id} title="Rebuild this report from saved evidence" onClick={() => { stop(); void regenerate(id); }}><RefreshCw className={cn("h-4 w-4", regenerating && "animate-spin")} />{regenerating ? "Regenerating…" : "Regenerate"}</button>
          <button type="button" className={btnGhost} disabled={askSyncing} onClick={() => void openAskReport()}><FileQuestion className="h-4 w-4" />{askSyncing ? "Opening…" : "Ask This Report"}</button>
          <ShareToLinkedIn subjectName={mp.subject.name} isSelf={!!userName && mp.subject.name.trim().toLowerCase() === userName.trim().toLowerCase()}
            signals={Array.from(new Set(mp.evidence.map((e) => e.normalizedSignal).filter(Boolean)))} />
          <button type="button" className={btnPrimary} onClick={saveVisualPdf}>
            <Printer className="h-4 w-4" />Save Visual PDF / Print
          </button>
          {installed && <a className={btnGhost} href={typeof window !== "undefined" ? reportPrintUrl(window.location.href) : "#"} target="_blank" rel="noopener noreferrer" aria-label="Open full visual report print view">
            <Printer className="h-4 w-4" />Open Browser Print View
          </a>}
          <details className="no-print relative border border-line px-3 py-2 text-sm">
            <summary className="cursor-pointer">Other export options</summary>
            <div className="mt-3 flex flex-col gap-2">
              <button type="button" className={btnGhost} disabled={pdfSaving} onClick={() => { void saveReadingPdf(); }}>
                <Download className="h-4 w-4" />{pdfSaving ? "Preparing…" : "Text-only PDF (no charts)"}
              </button>
              <span className="max-w-xs text-xs text-fg-muted">Text-only is for searchable reading or accessibility. Choose Save Visual PDF / Print for the designed report.</span>
            </div>
          </details>
          {canShareReport && <div className="flex w-full flex-wrap items-center gap-2">
            <select aria-label="Link expiration" className="border border-line bg-panel px-2 py-2 text-xs" value={shareDays} onChange={e => setShareDays(Number(e.target.value))}>
              <option value={1}>1-day link</option><option value={7}>7-day link</option><option value={30}>30-day link</option>
            </select>
            <button type="button" className={btnGhost} onClick={() => void issueShare()} disabled={shareBusy}><FileQuestion className="h-4 w-4" />{shareBusy ? "Creating…" : "Share Intel Report Only"}</button>
            <details className="relative w-full text-xs sm:w-auto" onToggle={event => { if (event.currentTarget.open) void refreshSavedLinks(); }}>
              <summary className="min-h-10 cursor-pointer border border-line px-3 py-2">Manage shared links ({reportShares.length})</summary>
              <div className="mt-2 max-h-80 w-full min-w-0 overflow-y-auto border border-line bg-black p-3 shadow-xl sm:absolute sm:right-0 sm:top-full sm:z-30 sm:w-[min(440px,calc(100vw-32px))]">
                <p className="mb-3 text-fg-muted">{linksLoading ? "Loading saved links…" : "Copy any previously created link. Expired or revoked links require a new link."}</p>
                {!reportShares.length && !linksLoading && <p className="py-3 text-fg-muted">No saved report links yet.</p>}
                {reportShares.map(link => {
                  const expired = Date.parse(link.expiresAt ?? "") <= Date.now();
                  const active = !expired && !link.revokedAt;
                  return <div key={link.id || link.token} className="border-b border-line py-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-fg-muted">Created {new Date(link.createdAt).toLocaleDateString()} · {link.revokedAt ? "Revoked" : expired ? "Expired" : "Active until " + new Date(link.expiresAt ?? link.createdAt).toLocaleDateString()}</span>
                      {active && <button type="button" className="text-amber underline disabled:opacity-50" disabled={shareBusy} onClick={() => link.id && void revokeShare(link.id)}>Revoke</button>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className={btnPrimary} onClick={() => void copyExistingShare(link.token)}>Copy Link</button>
                      <a href={"/shared-intel/" + encodeURIComponent(link.token)} target="_blank" rel="noopener noreferrer" className={btnGhost}>Open</a>
                    </div>
                    {!active && <p className="mt-2 text-fg-muted">This older link can be copied for reference, but it no longer grants report access. Create a new share link to send.</p>}
                  </div>;
                })}
              </div>
            </details>
            {manualShareUrl && <div className="w-full min-w-0 space-y-2 border border-[#a16b47] bg-[#100c09] p-3" aria-label="Reusable report share link">
              <label className="block font-mono text-xs text-amber" htmlFor="share-link-field">Your report link · tap to select</label>
              <input id="share-link-field" type="text" readOnly value={manualShareUrl}
                onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}
                className="w-full min-w-0 border border-line bg-black px-2 py-3 font-mono text-xs text-white" />
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={btnPrimary} onClick={() => void copyVisibleShareUrl()}>Copy Link Again</button>
                <button type="button" className={btnGhost} onClick={() => setManualShareUrl("")}>Hide Link</button>
              </div>
              <p className="text-xs text-fg-muted">If your device blocks automatic copying, press and hold the link above to copy it manually. Your link remains available in Manage shared links.</p>
            </div>}
          </div>}
          </div>}
        </div>}
        {intel && <IntelDetailsExpander />}
        {intel && <p className="no-print border-b border-line bg-panel px-4 py-2 text-xs text-fg-muted">To download the designed Intel Report with charts, evidence cards and expanded WHY explanations, choose <strong>Save Visual PDF / Print</strong>, then select Save as PDF. On iPhone: use the print preview Share option to save to Files. Text-only PDF is an optional separate export without graphics.</p>}
        {showDetailed && <WebReportNavigator intel={intel} quick={quick} hasDossier={!!mp.dossier} hasEvidence={m.evidenceCount > 0} />}
        <div className="no-print mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 pt-5 md:px-6">
          <span className="font-mono text-xs text-fg-muted">Thinking style · Why · Source</span>
          <button type="button" aria-expanded={showDetailed}
            className="min-h-10 border border-line-strong px-4 py-2 text-xs text-amber hover:border-amber"
            onClick={() => setShowDetailed(open => !open)}>
            {showDetailed ? "Show concise report" : "Explore extended analysis"}
          </button>
        </div>
        <div className="ms-report-body mx-auto max-w-5xl space-y-10 px-4 py-10 md:px-6">
          <section id="mp-report-cover" className="ms-report-page print-page flex min-h-[80vh] flex-col justify-between gap-6 p-6 md:p-10">
            <div className="font-mono text-xs tracking-[0.3em] text-amber">{quick ? "MINDPRINT / QUICK REPORT" : intel ? "MINDPRINT / INTEL REPORT · COMPLETE EVIDENCE EDITION" : "MINDPRINT / INTELLIGENCE REPORT"}</div>
            <div>
              <div className="eyebrow">Subject</div>
              <div className="mt-3 flex flex-wrap items-end gap-5">
                {mp.subject.photoUrl && (
                  <div className="shrink-0">
                    <SubjectAvatar subject={mp.subject} className="h-28 w-28" />
                    <PhotoCredit source={mp.subject.photoSource} />
                  </div>
                )}
                <div className="min-w-0">
                  {shared && <button type="button" onClick={onBrandTap}
                    aria-label="Aetheris identity mark. Tap three times to mark this as your own view."
                    title="Tap three times to mark your own view"
                    className="no-print mb-3 flex min-h-11 items-center gap-2 text-[#e1a16f] hover:text-[#ffd4af] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
                    <span aria-hidden="true" className="inline-flex h-9 w-9 items-center justify-center border border-[#e1a16f] font-display text-2xl">A</span>
                    <span className="font-mono text-sm font-bold tracking-[.2em]">AETHERIS</span>
                    {ownerMarked && <span className="ml-1 font-mono text-xs text-white/60">Own view</span>}
                  </button>}
                  <h1 className="ms-stencil-heading text-5xl">{mp.subject.name}</h1>
                  {normalizeLinkedIn(mp.subject.linkedinUrl || "") &&
                    <a href={normalizeLinkedIn(mp.subject.linkedinUrl || "")!} target="_blank" rel="noreferrer noopener"
                      className="mt-3 block break-all font-mono text-xs text-amber underline underline-offset-4">
                      LinkedIn: {normalizeLinkedIn(mp.subject.linkedinUrl || "")}
                    </a>}
                  <div className="mt-2 text-fg-muted">{mp.subject.role} · {mp.subject.company}</div>
                  {mp.competitiveLandscape?.company.toLowerCase() === mp.subject.company.toLowerCase() &&
                    mp.competitiveLandscape.companyWebsiteUrl?.startsWith("https://") &&
                    <a href={mp.competitiveLandscape.companyWebsiteUrl} target="_blank" rel="noreferrer noopener"
                      className="mt-3 block break-all font-mono text-xs text-amber underline underline-offset-4">
                      Current company website: {mp.competitiveLandscape.companyWebsiteUrl}
                    </a>}
                </div>
              </div>
              <div className="amber-rule my-6 w-48" />
              <div className="text-sm text-fg-muted">Professional thinking and working-style profile</div>
              {showDetailed && <div className="no-print mt-4 font-mono text-xs text-fg-dim">
                Version {rep.version} · Saved {rep.createdAt.slice(0, 10)} · Goal: {mp.goal}
              </div>}
              {mp.demo && <div className="mt-4 font-mono text-xs text-amber">DEMO · SYNTHETIC SUBJECT</div>}
            </div>
            {!shared && <div className="border border-[#b47850] bg-[#160e09] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#e2a277]">Interactive companion / Ask This Report</div>
              <a href={vaultAskReportUrl(rep.id)} className="mt-2 inline-flex items-center gap-2 break-all text-sm font-semibold text-white underline decoration-[#e2a277] underline-offset-4">
                <FileQuestion className="h-4 w-4 shrink-0" />Open the report analyst and scenario planner
              </a>
              <p className="mt-2 text-xs leading-5 text-white/70">Ask about the cited evidence, professional working-style hypotheses, or conditional life and business scenarios. Private workspace access required. This link stays clickable in your saved PDF.</p>
            </div>}
            {shared && <p className="border-l-2 border-amber pl-3 text-xs text-fg-muted">This is a read-only, time-limited Intel Report. The link does not provide access to Mindprint, other profiles, or private workspace tools.</p>}
            <p className="text-xs text-fg-dim">Hypotheses derived from observable professional communication. Not a psychological assessment. No protected or sensitive attributes inferred.</p>
            {quick && <ul className="space-y-0.5 font-mono text-[11px] text-fg-dim">{mp.sources.map((src) => <li key={src.id} className="break-words">{src.date} · {SOURCE_LABEL[src.type]} · {src.name} · {src.observationType}</li>)}</ul>}
          </section>

          <ThinkingWhySourceReport mp={mp} model={m} compact={quick} />

          {!quick && <section id="mp-report-connection-views" className="ms-report-section no-print">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <div>
                <p className="eyebrow text-amber">Interactive connections</p>
                <h2 className="mt-1 text-xl font-semibold">Mind Map &amp; 3D Brain</h2>
              </div>
              <div role="group" aria-label="Choose a connection view" className="flex gap-2">
                <button type="button" aria-pressed={connectionView === "mindmap"} onClick={() => setConnectionView("mindmap")}
                  className={connectionView === "mindmap" ? "border border-amber bg-amber/10 px-3 py-2 text-sm text-amber" : "border border-line px-3 py-2 text-sm text-fg-muted"}>Mind Map Connections</button>
                <button type="button" aria-pressed={connectionView === "brain"} onClick={() => setConnectionView("brain")}
                  className={connectionView === "brain" ? "border border-amber bg-amber/10 px-3 py-2 text-sm text-amber" : "border border-line px-3 py-2 text-sm text-fg-muted"}>3D Brain</button>
              </div>
            </div>
            {connectionView === "mindmap" ? <ThinkingGraphPanel mp={mp} model={m} expanded={intel} /> : <BrainConnectionPathPanel mp={mp} model={m} />}
          </section>}

          {showDetailed && <div className="space-y-10">
          {!quick && <div id="mp-report-quality"><ResearchReadinessPanel mp={mp} /></div>}

          <section id="mp-report-competition" className="ms-report-section"><H n="00c" t="Competitor Intelligence" /><CompetitiveLandscapePanel company={mp.subject.company} landscape={mp.competitiveLandscape} compact /></section>
          {!!mp.requestedResearch?.length && <section id="mp-report-requested" className="ms-report-section">
            <H n="00r" t="Requested Public Research" />
            <p className="mb-4 text-sm text-fg-muted">Additional topics requested by the report owner. Findings are public research references, not claims about private behavior or proof of business outcomes.</p>
            <div className="space-y-4">{mp.requestedResearch.map(item => <div key={item.question} className="rounded-lg border border-line p-4">
              <h3 className="text-base font-semibold">{item.question}</h3>
              <p className="mt-1 text-xs text-fg-muted">{item.searchedAt.slice(0, 10)} · {item.findings.length} cited public sources</p>
              {item.findings.length ? <ul className="mt-3 space-y-3">{item.findings.map(hit => <li key={hit.url} className="border-l-2 border-amber/50 pl-3">
                <a href={hit.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-amber underline underline-offset-2">{hit.title}</a>
                <p className="mt-1 text-xs leading-5 text-fg-muted">{hit.excerpt}</p>
              </li>)}</ul> : <p className="mt-3 text-sm text-fg-muted">No matching public-source result was established. This is a research gap, not a negative finding.</p>}
            </div>)}</div>
          </section>}
          <div id="mp-report-method"><AnalysisPipelinePage mp={mp} model={m} report={rep} /></div>

          {quick ? <><div id="mp-report-quick"><QuickReportBody mp={mp} /></div><div id="mp-report-triangulation"><EvidenceTriangulationPanel mp={mp} /></div></> : <>
          <section id="mp-report-snapshot" className="ms-report-section"><H n="01" t="Executive Snapshot" /><div className="space-y-2">{m.synthesis.map((s) => <p key={s}>{s}</p>)}</div></section>
          {mp.dossier && <section id="mp-report-dossier" className="ms-report-section"><H n="01b" t="Investigative Dossier" /><DossierView d={mp.dossier} name={mp.subject.name} /></section>}
          <div id="mp-report-footprint"><ResearchFootprintPanel mp={mp} /></div>
          <div id="mp-report-triangulation"><EvidenceTriangulationPanel mp={mp} /></div>

          <section id="mp-report-casebook" className="ms-report-section"><H n="01e" t="Forensic Casebook" /><ForensicCasebookPanel mp={mp} model={m} expanded={intel} /></section>
          <section id="mp-report-decision-lab" className="ms-report-section"><H n="01f" t="Decision and Evidence Lab" /><DecisionEvidenceLabPanel mp={mp} model={m} expanded={intel} readOnly={!!shared} /></section>

          {m.evidenceCount > 0 && <section id="mp-report-visuals" className="ms-report-section">
            <H n="01c" t="Evidence Visualization" />
            <p className="mb-4 text-sm text-fg-muted">Observed evidence grouped by category, alongside relative signal strength. Descriptive only; not a diagnostic or psychometric assessment.</p>
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="min-w-0">
                <DitherDonutChart data={evidenceMix} title="Evidence distribution" description="Recorded evidence from this Mindprint" />
              </div>
              <div className="ms-surface min-w-0 p-4">
                {m.thinking.filter(t => t.claim.evidence.length).length >= 3
                  ? <ChartRadarDither title="Observed thinking signals" data={m.thinking.filter(t => t.claim.evidence.length).slice(0, 8).map(t => ({ label: t.label, value: t.strength, max: 100 }))} />
                  : <div className="p-6 text-sm text-fg-muted">Not enough independent thinking signals for a radar chart.</div>}
              </div>
            </div>
          </section>}
          <section id="mp-report-communication" className="ms-report-section"><H n="02" t="Communication DNA" /><M.CommunicationDNA m={m} /></section>
          <section id="mp-report-thinking" className="ms-report-section"><H n="03" t="Thinking Architecture" /><M.ThinkingArchitecture m={m} /></section>
          <section id="mp-report-decisions" className="ms-report-section"><H n="04" t="Decision Architecture" /><M.DecisionArchitecture m={m} /></section>
          <section id="mp-report-trust" className="ms-report-section"><H n="05" t="Trust Architecture" /><M.TrustArchitecture m={m} /></section>
          <section id="mp-report-ledger" className="ms-report-section"><H n="06" t="Evidence Ledger Summary" /><div className="grid gap-6 md:grid-cols-2"><M.ConfidenceBySource m={m} /><M.AttentionMap m={m} /></div><div className="mt-6"><M.CoverageMatrix m={m} mp={mp} /></div></section>
          <section id="mp-report-why" className="ms-report-section"><H n="07" t="Why Me / Why Them / Why Now" /><div className="grid gap-4 md:grid-cols-3">{([["Why Them", why.whyThem], ["Why Me", why.whyMe], ["Why Now", why.whyNow]] as const).map(([t, items]) => <div key={t} className="rounded-md border border-line bg-panel p-4"><div className="eyebrow mb-2 text-amber">{t}</div>{items.map((i) => <p key={i.text} className="mb-2 text-sm">{i.text} <span className="font-mono text-[10px] text-fg-dim">[{i.evidence.length} ev]</span></p>)}</div>)}</div></section>
          <section id="mp-report-meeting" className="ms-report-section print-page"><H n="08" t="Meeting Strategy" /><MeetingBrief mp={mp} m={m} /></section>
          <section id="mp-report-questions" className="ms-report-section"><H n="09" t="Questions & Objections" /><div className="space-y-2">{predictQuestions(m).map((q) => <div key={q.category} className="flex justify-between border-b border-line py-2 text-sm"><span><span className="eyebrow mr-2 text-amber">{q.category}</span>{q.question}</span><ConfidenceBadge score={q.claim.confidence.score} /></div>)}</div></section>
          <section id="mp-report-messages" className="ms-report-section"><H n="10" t="Message Strategy" /><div className="rounded-md border border-line bg-panel p-4"><div className="eyebrow mb-2">Evidence-first structure</div><pre className="whitespace-pre-wrap font-sans text-sm">{msg.text}</pre><ul className="mt-2 text-xs text-fg-muted">{msg.reasons.map((r) => <li key={r}>› {r}</li>)}</ul></div></section>
          <section id="mp-report-methodology" className="ms-report-section"><H n="11" t="Confidence & Methodology" /><p className="text-sm text-fg-muted">Confidence = saturate(Σ weight × reliability × recency × observation type × repetition × cross-source agreement) − contradiction penalty, clamped 0–100. Recency half-life {SCORING.recencyHalfLifeDays} days. Fewer than {SCORING.minEvidenceForStrong} records cannot exceed Moderate. Scores are model confidence and relative signal strength, not measurements.</p>
            <div className="mt-4 eyebrow mb-1">Blind spots</div><ul className="text-sm text-fg-muted">{m.blindSpots.map((b) => <li key={b}>· {b}</li>)}</ul>
            <div className="mt-4 eyebrow mb-1">Sources</div><ul className="text-sm">{mp.sources.map((s) => <li key={s.id} className="font-mono text-xs">{s.date} · {SOURCE_LABEL[s.type]} · {s.name} · {s.observationType}</li>)}</ul></section>
          {intel && <>
            <QuickReportBody mp={mp} />
            <section id="mp-report-language" className="ms-report-section"><H n="12a" t="Complete Communication & Language Fingerprint" /><M.LanguageFingerprint m={m} /></section>
            <section id="mp-report-priorities" className="ms-report-section"><H n="12b" t="Priorities and Professional Focus" /><M.PrioritySignals m={m} /></section>
            <section id="mp-report-friction" className="ms-report-section"><H n="12c" t="Friction & Working Differences" /><M.FrictionMap m={m} /></section>
            <section id="mp-report-risk" className="ms-report-section"><H n="12d" t="Risk, Change & Implementation" /><M.RiskChange m={m} /></section>
            <section id="mp-report-leadership" className="ms-report-section"><H n="12e" t="Leadership & Collaboration Signals" /><M.LeadershipSignals m={m} /></section>
            <section id="mp-report-contradictions" className="ms-report-section"><H n="12f" t="Contradictions and Alternative Explanations" /><M.ContradictionEngine m={m} /></section>
            <section id="mp-report-proof" className="ms-report-section"><H n="12g" t="Proof Preferences" /><M.ProofPreferences m={m} /></section>
          </>}
          <section id="mp-report-appendix" className="ms-report-section"><H n="12" t="Appendix: Evidence" /><div className="ms-report-evidence-grid grid min-w-0 gap-3 md:grid-cols-2">{mp.evidence.map((e) => <EvidenceCard key={e.id} e={e} />)}</div></section>
          </>}
          </div>}
        </div>
        {!shared && <ReportAssistant reportId={rep.id} subject={mp.subject.name} open={askOpen} onClose={() => setAskOpen(false)} />}
      </div>
    </ExplainProvider>
  );
}

