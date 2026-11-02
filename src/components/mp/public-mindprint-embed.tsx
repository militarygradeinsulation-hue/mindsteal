import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight, Check, ExternalLink, Fingerprint, LockKeyhole, Search, ShieldCheck,
  Sparkles, Network, BookOpen, Copy, LoaderCircle, AlertCircle, ChevronRight,
} from "lucide-react";
import type { QuickMindmap, QuickMindmapNode } from "@/lib/mindprint/embed-mindmap";
import type { PublicPreview } from "@/lib/mindprint/public-report";
import { DeepMindprintReport, type DeepMindprintData } from "./public-expanded-report";

type ScanResult = {
  preview?: PublicPreview;
  intelligence?: DeepMindprintData;
  map?: QuickMindmap | null;
  saved?: boolean;
  saveMessage?: string;
  needsMoreEvidence?: boolean;
  error?: string;
  code?: string;
  canUseTextInstead?: boolean;
  retryAfterSeconds?: number;
};

const lenses = [
  { id: "communication", label: "Communication", question: "How do you explain yourself?", signal: "Message structure, emphasis, detail and tone", prompt: "Would you rather start with the bigger picture or the specifics?" },
  { id: "thinking", label: "Thinking", question: "How do you connect ideas?", signal: "Patterns in reasoning, framing and problem solving", prompt: "What information would help you see the problem more clearly?" },
  { id: "decisions", label: "Decisions", question: "How do you approach choices?", signal: "Language around evidence, risk and action", prompt: "What would you need to know before making this decision?" },
  { id: "trust", label: "Trust", question: "What proof matters to you?", signal: "Credibility, collaboration and accountability cues", prompt: "What evidence would make a recommendation credible to you?" },
  { id: "priorities", label: "Priorities", question: "What repeatedly gets your attention?", signal: "Recurring themes and stated professional values", prompt: "Which of these topics is most important in your current work?" },
  { id: "leadership", label: "Leadership", question: "How might you coordinate with others?", signal: "Language about teams, ownership and influence", prompt: "What makes collaboration effective from your perspective?" },
] as const;

function LensCard({ node, index }: { node: QuickMindmapNode | undefined; index: number }) {
  const lens = lenses[index];
  const supported = !!node && node.evidenceCount > 0;
  return (
    <article className="min-w-0 border border-[#4b3830] bg-[#100f0e] p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[.16em] text-[#d4a27e]">
          {String(index + 1).padStart(2, "0")} / {lens.label}
        </span>
        <span className={"font-mono text-[10px] " + (supported ? "text-[#a4d9c0]" : "text-[#96938f]")}>
          {supported ? node.evidenceCount + " evidence record" + (node.evidenceCount === 1 ? "" : "s") : "Not established"}
        </span>
      </div>
      <h4 className="mt-4 text-lg font-semibold leading-snug text-white">{lens.question}</h4>
      <p className="mt-2 text-xs leading-6 text-white/60">{lens.signal}</p>
      <div className="mt-4 border-t border-[#3d322d] pt-4">
        <p className="font-mono text-[10px] uppercase tracking-widest text-[#c99b79]">
          {supported ? "Evidence-backed observation" : "Evidence gap"}
        </p>
        <p className="mt-2 text-sm leading-7 text-white/85">
          {supported ? node.detail : "The available professional sources do not establish this pattern yet. We won't invent an interpretation."}
        </p>
        {supported && node.source && (
          <p className="mt-3 break-words text-xs text-[#b5a89e]">
            Source: {node.sourceUrl ?
              <a className="underline underline-offset-4 hover:text-white" href={node.sourceUrl} target="_blank" rel="noopener noreferrer">{node.source}</a>
              : node.source}
          </p>
        )}
      </div>
      <div className="mt-4 border-l-2 border-[#b5815d] bg-[#1a1512] px-3 py-3">
        <span className="font-mono text-[10px] uppercase text-[#ddb18e]">Question to test the interpretation</span>
        <p className="mt-1 text-xs leading-6 text-white/80">{lens.prompt}</p>
      </div>
    </article>
  );
}

function SampleReport() {
  return (
    <div className="relative overflow-hidden rounded-sm border border-[#584338] bg-[#100e0d]">
      <div className="flex items-center justify-between gap-2 border-b border-[#4e3a2f] px-4 py-4">
        <span className="font-mono text-[10px] uppercase tracking-widest text-[#d2a483]">What Mindprint examines</span>
        <span className="font-mono text-[9px] uppercase tracking-wider text-white/50">Report preview / illustration</span>
      </div>
      <div className="p-4 sm:p-5">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-12 shrink-0 place-items-center border border-[#ae805d] text-[#f0bd95]"><Fingerprint size={26}/></span>
          <div>
            <h3 className="font-semibold text-white">The way you work, in context</h3>
            <p className="mt-1 text-xs text-white/55">A six-lens, evidence-linked quick report</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {lenses.map((lens, i) =>
            <div key={lens.id} className="min-w-0 border border-[#4f3930] bg-black/50 p-3">
              <div className="font-mono text-[10px] text-[#d2a483]">{String(i+1).padStart(2,"0")}</div>
              <div className="mt-2 text-xs font-semibold text-white">{lens.label}</div>
              <div className="mt-2 h-1 bg-[#44352c]"><div className="h-full w-2/3 bg-[#b98b67]"/></div>
            </div>)}
        </div>
        <div className="mt-4 space-y-3 border-t border-[#4f3930] pt-4">
          <p className="text-sm font-semibold text-white">More than a personality label</p>
          <p className="text-xs leading-6 text-white/70">
            We map how a person explains problems, signals priorities, discusses proof, and frames decisions.
            Each supported interpretation has source evidence; unknowns stay visible.
          </p>
        </div>
        <div className="mt-4 border border-dashed border-[#6e4d38] px-3 py-3 font-mono text-[10px] leading-6 uppercase tracking-wider text-[#ddb18e]">
          What they emphasize → How they frame decisions → What to ask next
        </div>
      </div>
    </div>
  );
}

function DetailedReport({ preview, map, saved, saveMessage, standalone = false }: {
  preview: PublicPreview; map: QuickMindmap | null; saved: boolean; saveMessage: string; standalone?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const supportedNodes = map?.nodes.filter(node => node.evidenceCount > 0).length ?? 0;
  const canSignal = !!map && supportedNodes > 0 && preview.evidenceCount > 0;
  const summary = [
    "Mindprint Quick Report: " + preview.name,
    "Professional context: " + preview.role + " / " + preview.company,
    "Sources: " + preview.sourceCount + "; evidence signals: " + preview.evidenceCount,
    "Source coverage: " + preview.coverage,
    ...lenses.map((lens, index) => {
      const node = map?.nodes.find(n => n.id === lens.id);
      return lens.label + ": " + (node?.evidenceCount ? node.detail : "Not established from available sources.");
    }),
    "This is a professional evidence interpretation, not a psychological diagnosis or direct access to private thoughts.",
  ].join("\n\n");

  async function copySummary() {
    try { await navigator.clipboard.writeText(summary); setCopied(true); }
    catch { setCopied(false); }
  }

  return (
    <section className="space-y-5" aria-label="Your professional thinking and working-style quick report">
      <div className="border border-[#9a6546] bg-[#17110e] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[10px] uppercase tracking-[.14em] text-[#e1a87d]">{standalone ? "Mindprint / Quick Intelligence Report" : "Mindprint by Aetheris / Quick Intelligence Report"}</span>
          <span className="border border-[#78553c] px-2 py-1 font-mono text-[10px] uppercase text-white/65">{preview.coverage === "report_ready" ? "Evidence-backed" : "Limited coverage"}</span>
        </div>
        <h2 className="mt-5 font-semibold text-3xl leading-tight text-white">{preview.name}</h2>
        <p className="mt-2 text-sm leading-6 text-white/65">{preview.role} · {preview.company}</p>
        <h3 className="mt-6 max-w-2xl text-xl font-semibold leading-snug text-white sm:text-2xl">
          What your professional words may reveal about how you think and work.
        </h3>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-white/75">
          This report is based on traceable professional text. It separates what was observed, what can reasonably be
          hypothesized, and which parts of your working style still need a real conversation.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            [String(preview.sourceCount), "Attributable sources"],
            [String(preview.evidenceCount), "Evidence signals"],
            [String(supportedNodes) + " / 6", "Supported lenses"],
            [String(preview.distinctPassages), "Distinct passages"],
          ].map(([value, label]) =>
            <div key={label} className="min-w-0 border border-[#694a36] bg-black/30 p-3">
              <div className="text-2xl font-bold text-white">{value}</div>
              <p className="mt-2 font-mono text-[10px] uppercase text-white/55">{label}</p>
            </div>)}
        </div>
        {saveMessage && <p className={"mt-4 border p-3 text-xs leading-6 " + (saved ? "border-[#7b684f] text-[#d7b59a]" : "border-[#514032] text-white/55")}>{saveMessage}</p>}
      </div>
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><span className="font-mono text-[10px] uppercase tracking-[.16em] text-[#d8a47c]">01 / Thinking architecture</span>
            <h3 className="mt-2 text-2xl font-semibold">Six lenses. One professional record.</h3>
          </div>
          <Network className="shrink-0 text-[#bc8864]" size={24}/>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {lenses.map((lens,i) =>
            <LensCard key={lens.id} index={i} node={map?.nodes.find(n=>n.id===lens.id)} />)}
        </div>
      </div>
      <div className="border border-[#534236] bg-[#110f0d] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2 text-[#d6a17a]"><BookOpen size={18}/><span className="font-mono text-[10px] uppercase tracking-widest">02 / What the actual record says</span></div>
        {preview.highlights.length ? preview.highlights.map((item,i) =>
          <article key={i} className="mb-3 border-l-2 border-[#bc845a] bg-[#191410] px-4 py-4">
            <h4 className="text-sm font-semibold">{item.label}</h4>
            <p className="mt-2 text-xs leading-6 text-white/70">{item.observation}</p>
            <blockquote className="mt-3 border-l border-[#75543c] pl-3 text-sm leading-6 text-white/90">“{item.evidence}”</blockquote>
            <p className="mt-3 break-words text-xs text-white/55">{item.sourceUrl ?
              <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{item.source}</a>
              : item.source}</p>
          </article>)
          : <p className="text-sm leading-7 text-white/70">No attributable passages were retrieved. Add permitted professional writing to support a meaningful interpretation.</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="border border-[#694a36] bg-[#1c1410] p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-[#dba77d]">03 / How to use this intelligence</p>
          <h3 className="mt-3 text-xl font-semibold">A better conversation, not a label.</h3>
          <p className="mt-3 text-sm leading-7 text-white/70">
            Use the observed patterns to prepare clearer questions, adapt the way you present evidence,
            and test whether two people understand the same decision differently.
          </p>
        </div>
        <div className="border border-[#694a36] bg-[#1c1410] p-5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-[#dba77d]">04 / What we still don't know</p>
          <h3 className="mt-3 text-xl font-semibold">The evidence has boundaries.</h3>
          <p className="mt-3 text-sm leading-7 text-white/70">
            Professional posts cannot establish private beliefs, real-life behavior, or performance under pressure.
            Confirm important interpretations directly with the person.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => void copySummary()} className="inline-flex min-h-11 items-center gap-2 border border-[#9c7354] px-4 text-sm font-semibold hover:bg-[#24170e]">
          {copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? "Summary copied" : "Copy quick report"}
        </button>
        {!standalone && <a href="https://mindsteal.lovable.app/#try-mindprint" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 border border-[#dba47b] px-4 text-sm font-bold text-[#eec1a0] hover:bg-[#24170e]">
          Get full report · $20 <ExternalLink size={16}/>
        </a>}
        {!standalone && <a href="https://aetheris-research.lovable.app/connect" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 bg-[#dba47b] px-4 text-sm font-bold text-black hover:bg-[#edbc97]">
          Connect X-Ray + Mindprint <ExternalLink size={16}/>
        </a>}
      </div>
      <p className="text-[11px] leading-6 text-white/55">
        {preview.limitation} {preview.nextStep} Mindprint does not read private thoughts or diagnose personality.
        This quick report is not sufficient by itself for hiring, promotion, termination, or other consequential decisions.
      </p>
      {!canSignal && <p role="status" className="border border-[#6a533d] p-3 text-xs text-[#e5bc99]">
        The evidence is not yet substantial enough to mark this scan as a completed, source-backed Mindprint. You can add additional authorized professional text and rescan.
      </p>}
    </section>
  );
}

export function PublicMindprintEmbed({ standalone = false, initialMode = "paste", initialUrl = "" }: {
  standalone?: boolean; initialMode?: "paste" | "url"; initialUrl?: string;
} = {}) {
  const [url, setUrl] = useState(() => {
    try {
      const parsed = new URL(initialUrl);
      const host = parsed.hostname.toLowerCase();
      return parsed.protocol === "https:" && (host === "linkedin.com" || host === "www.linkedin.com")
        && /^\/in\/[a-z0-9_-]+\/?$/i.test(parsed.pathname) ? parsed.toString() : "";
    } catch { return ""; }
  });
  const [inputMode, setInputMode] = useState<"paste" | "url">(initialMode);
  const [consent, setConsent] = useState(false);
  const [profileText, setProfileText] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PublicPreview | null>(null);
  const [intelligence, setIntelligence] = useState<DeepMindprintData | null>(null);
  const [map, setMap] = useState<QuickMindmap | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [error, setError] = useState("");
  const [publicQuotaReached, setPublicQuotaReached] = useState(false);

  // A completed embedded scan should reveal the detailed report in its own
  // iframe viewport, rather than leaving readers at the top of the form.
  useEffect(() => {
    if (!standalone || !preview) return;
    const frame = window.requestAnimationFrame(() => {
      const report = document.getElementById("mindprint-report");
      if (!report) return;
      const target = window.scrollY + report.getBoundingClientRect().top - 12;
      window.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [standalone, preview?.id]);

  async function scan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!consent) { setError("Confirm that you own the profile or have permission to analyze it."); return; }
    if (inputMode === "paste" && profileText.trim().length < 16) {
      setError("Paste a name, title and company (at least 16 characters), or use the LinkedIn URL option."); return;
    }
    if (inputMode === "url" && !url.trim()) { setError("Enter a LinkedIn profile URL."); return; }
    setBusy(true); setError(""); setPublicQuotaReached(false);
    try {
      const response = await fetch("/api/public/mindprint?action=scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({url: inputMode === "url" ? url.trim() : "", consent: true, profileText: inputMode === "paste" || pasteOpen ? profileText.trim() || undefined : undefined}),
      });
      const result = await response.json() as ScanResult;
      if (!response.ok) {
        if (response.status === 429 && result.code === "FREE_SCAN_LIMIT" && result.canUseTextInstead) {
          setPublicQuotaReached(true);
          setPasteOpen(true);
        }
        throw new Error(result.error || "The scan could not be completed.");
      }
      if (!result.preview) throw new Error("No preview was returned.");
      setPreview(result.preview);
      setIntelligence(result.intelligence ?? null);
      setPublicQuotaReached(false);
      setMap(result.map ?? null);
      setSaved(Boolean(result.saved));
      setSaveMessage(result.saveMessage ?? "");
      if (result.needsMoreEvidence && inputMode === "url") setPasteOpen(true);
      // Completion signal only. Never transmit the name, profile URL, source text,
      // citations, report body or cloud vault data to the embedding website.
      const supported = (result.map?.nodes ?? []).filter(n => n.evidenceCount > 0).length;
      if (!standalone && supported && result.preview.evidenceCount > 0 && window.parent !== window) {
        window.parent.postMessage(
          { type: "aetheris:mindprint-completed", version: 1 },
          "https://aetheris-research.lovable.app",
        );
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to complete this scan.";
      setError(message);
      if (inputMode === "url" && /source|public|paste|material|insufficient|evidence/i.test(message)) setPasteOpen(true);
    } finally { setBusy(false); }
  }

  return (
    <main className={standalone
      ? "min-h-screen min-w-0 bg-[#0c0e12] p-2 text-white sm:p-4"
      : "min-h-screen bg-[#080808] p-3 text-white sm:p-5"}>
      <div className={standalone
        ? "mx-auto min-w-0 max-w-[1100px] overflow-hidden rounded-lg border border-[#74513a] bg-[#0b0a09]"
        : "mx-auto max-w-[1000px] overflow-hidden border border-[#74513a] bg-[#0b0a09]"}>
        {standalone && <header className="border-b border-[#51392c] px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#d6a078]">
              <Fingerprint size={17}/> MINDPRINT / SCAN & REPORT
            </p>
            {preview && <button type="button" onClick={() => {
              setPreview(null); setMap(null); setIntelligence(null); setSaved(false); setSaveMessage("");
              setError(""); setPublicQuotaReached(false);
            }} className="min-h-10 rounded border border-[#a77b59] px-4 text-xs font-semibold text-[#efc5a4]">
              New Mindprint
            </button>}
          </div>
          {!preview && <p className="mt-2 text-sm text-white/70">
            Paste authorized professional writing or scan a permitted public LinkedIn profile.
          </p>}
        </header>}
        {!standalone && <header className="border-b border-[#51392c] p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.15em] text-[#d6a078]"><Fingerprint size={17}/> MINDPRINT SOFTWARE BY AETHERIS</span>
            <span className="flex items-center gap-1.5 border border-[#514032] px-2 py-1 font-mono text-[10px] uppercase text-white/60"><ShieldCheck size={13}/> Public quick report · no access code</span>
          </div>
          <h1 className="mt-6 text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl">
            See what someone's professional words may reveal about how they think.
          </h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-white/70">
            Most profiles tell you what someone does. Mindprint examines how they communicate ideas, frame decisions,
            discuss trust, and describe working with others. Discover patterns, their evidence, and what we still can't know.
          </p>
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[#3c312a] pt-4 font-mono text-[10px] uppercase text-white/60">
            <span>01 / Source</span><span>02 / Analyze</span><span>03 / Understand</span>
          </div>
        </header>}

        {(!standalone || !preview) && <div className={standalone
          ? "grid gap-4 p-4 sm:p-6"
          : "grid gap-6 p-5 sm:p-7 lg:grid-cols-[.92fr_1.08fr]"}>
          <section aria-label="Scan a professional profile" className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[.14em] text-[#d6a078]">Quick paste or LinkedIn profile</p>
            <h2 className="mt-3 text-2xl font-semibold">Who are we studying?</h2>
            <p className="mt-3 text-sm leading-7 text-white/65">
              Paste a short professional contact summary or use the LinkedIn URL.
              Short contact details support a limited preview; examples of professional writing produce better evidence.
            </p>
            <form className="mt-6 space-y-4" onSubmit={scan}>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Mindprint input method">
                <button type="button" aria-pressed={inputMode === "paste"} onClick={() => {setInputMode("paste");setError("");}}
                  className={`min-h-11 border px-2 text-sm font-semibold ${inputMode === "paste" ? "border-[#d8a079] bg-[#332219] text-white" : "border-[#674631] text-white/65"}`}>
                  Quick Paste
                </button>
                <button type="button" aria-pressed={inputMode === "url"} onClick={() => {setInputMode("url");setError("");}}
                  className={`min-h-11 border px-2 text-sm font-semibold ${inputMode === "url" ? "border-[#d8a079] bg-[#332219] text-white" : "border-[#674631] text-white/65"}`}>
                  LinkedIn URL
                </button>
              </div>
              {inputMode === "paste" ? (
                <div>
                  <label htmlFor="public-embed-text" className="block text-xs font-semibold uppercase tracking-wider text-[#e5ba97]">Paste LinkedIn contact info</label>
                  <textarea id="public-embed-text" required rows={4} maxLength={10000}
                    value={profileText} onChange={e=>setProfileText(e.target.value)}
                    placeholder={"Jane Smith\nOperations Director at Acme Manufacturing\nAbout: I lead cross-functional teams..."}
                    className="mt-2 w-full resize-y border border-[#674631] bg-black p-3 text-sm text-white outline-none focus:border-[#dba47b]" />
                  <p className="mt-2 text-[11px] leading-5 text-white/55">
                    A name, title and company can create a limited contact preview. Add professional writing for stronger conclusions. The pasted material is user-provided, not verified LinkedIn data.
                  </p>
                </div>
              ) : (
                <div>
                  <label htmlFor="public-embed-linkedin" className="block text-xs font-semibold uppercase tracking-wider text-[#e5ba97]">LinkedIn profile URL</label>
                  <input id="public-embed-linkedin" type="url" required autoComplete="url" inputMode="url"
                    value={url} onChange={e => setUrl(e.target.value)} placeholder="https://www.linkedin.com/in/username"
                    className="mt-2 min-h-12 w-full min-w-0 border border-[#674631] bg-black px-3 text-sm text-white outline-none focus:border-[#dba47b]" />
                </div>
              )}
              <label className="flex items-start gap-3 text-xs leading-6 text-white/70">
                <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 size-4 shrink-0 accent-[#dba47b]" />
                <span>I own this profile or have permission to analyze its professional content and save source-backed findings {standalone ? "in this research system." : "in Aetheris's research intake."}</span>
              </label>
              {inputMode === "url" && <button type="button" onClick={() => setPasteOpen(v => !v)}
                className="text-left text-xs text-[#e8b58f] underline underline-offset-4">
                {pasteOpen ? "Hide additional writing" : "Add permitted professional writing"}
              </button>}
              {inputMode === "url" && pasteOpen && (
                <div className="border border-[#4f382a] bg-[#110f0d] p-3">
                  <label htmlFor="public-embed-additional-text" className="block text-xs font-semibold">About section or professional posts</label>
                  <textarea id="public-embed-additional-text" rows={5} maxLength={10000}
                    value={profileText} onChange={e => setProfileText(e.target.value)}
                    placeholder="Paste an authorized About section or professional post..."
                    className="mt-2 w-full resize-y border border-[#674631] bg-black p-3 text-sm text-white focus:border-[#dba47b]" />
                  <p className="mt-2 text-[11px] leading-5 text-white/55">
                    Pasted writing is marked user-provided and never misrepresented as independently retrieved LinkedIn material.
                  </p>
                </div>
              )}
              <button type="submit" disabled={busy || !consent} className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-[#d8a079] px-4 text-sm font-bold text-black hover:bg-[#f0be96] disabled:cursor-not-allowed disabled:opacity-40">
                {busy ? <><LoaderCircle size={17} className="animate-spin"/> Researching sources…</> : <><Search size={17}/> Build My Quick Mindprint <ArrowRight size={16}/></>}
              </button>
              {error && <div role="alert" className="border border-red-600/60 bg-red-950/20 p-3 text-xs leading-6 text-red-200">
                <p className="flex gap-2"><AlertCircle size={16} className="mt-1 shrink-0" />{error}</p>
                {publicQuotaReached && inputMode === "url" && <button type="button"
                  className="mt-3 border border-[#d8a079] px-4 py-2 font-semibold text-[#f1be96] underline underline-offset-4"
                  onClick={() => {
                    setPasteOpen(true);
                    document.getElementById("public-embed-additional-text")?.scrollIntoView({behavior:"smooth",block:"center"});
                    document.getElementById("public-embed-additional-text")?.focus();
                  }}>Paste authorized professional writing instead</button>}
              </div>}
              {busy && <p role="status" className="text-xs leading-6 text-[#d7a37d]">Checking professional sources and generating the preview. No invented evidence.</p>}
            </form>
            {!standalone && <div className="mt-6 grid gap-3 border-t border-[#3f342e] pt-5">
              {[
                ["Trace the language", "Find what was actually written, and where it came from."],
                ["Interpret the signal", "Compare recurring statements across six professional lenses."],
                ["Ask the right questions", "Turn uncertain patterns into better conversations."],
              ].map(([title, body], index) =>
                <div key={title} className="flex gap-3">
                  <span className="font-mono text-xs text-[#d5a17b]">{String(index+1).padStart(2,"0")}</span>
                  <p className="text-xs leading-6 text-white/65"><strong className="text-white">{title}.</strong> {body}</p>
                </div>)}
            </div>}
          </section>
          {!standalone && <div className="min-w-0">{preview ? <div className="space-y-3">
            <div className="border border-[#614534] bg-[#120e0c] p-4">
              <span className="font-mono text-[10px] uppercase text-[#dba47b]">Quick report created</span>
              <h3 className="mt-2 text-lg font-semibold">{preview.name}</h3>
              <p className="mt-2 text-xs leading-6 text-white/70">{preview.sourceCount} sources · {preview.evidenceCount} evidence signals · {preview.coverage.replaceAll("_", " ")} coverage</p>
              <a href="#mindprint-report" className="mt-4 inline-flex items-center gap-2 text-sm text-[#dba47b] underline underline-offset-4">
                Read your full quick report <ChevronRight size={15}/>
              </a>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {lenses.slice(0,3).map((lens,i) =>
                <div key={lens.id} className="border border-[#513a2e] bg-[#15100e] p-3">
                  <p className="font-mono text-[9px] text-[#e0ab84]">0{i+1}</p>
                  <p className="mt-2 text-xs font-semibold">{lens.label}</p>
                  <p className="mt-1 text-[10px] text-white/55">{map?.nodes.find(n=>n.id===lens.id)?.evidenceCount ?? 0} records</p>
                </div>)}
            </div>
          </div> : <SampleReport/>}</div>}
        </div>}
        {preview && <div id="mindprint-report" className="border-t border-[#6e4b36] p-4 sm:p-6">
          {intelligence ? <>
            <DeepMindprintReport data={intelligence}/>
            <details className="mt-5 rounded-lg border border-[#6e4b36] bg-[#15100e] p-4">
              <summary className="cursor-pointer font-mono text-xs font-semibold uppercase tracking-widest text-[#e6b68d]">
                View original six-lens Quick Report
              </summary>
              <div className="mt-4">
                <DetailedReport preview={preview} map={map} saved={saved} saveMessage={saveMessage} standalone={standalone}/>
              </div>
            </details>
          </> : <DetailedReport preview={preview} map={map} saved={saved} saveMessage={saveMessage} standalone={standalone}/>}
        </div>}
        {!standalone && <footer className="border-t border-[#45362d] p-4 text-center text-[11px] leading-6 text-white/50">
          Mindprint is professional-source analysis, not literal mind reading. Public Quick Reports require no access code.
          <a href="https://mindsteal.lovable.app" target="_blank" rel="noopener noreferrer" className="ml-2 text-[#e8b48d] underline underline-offset-4">Explore Mindprint <ExternalLink size={12} className="inline"/></a>
        </footer>}
      </div>
    </main>
  );
}
