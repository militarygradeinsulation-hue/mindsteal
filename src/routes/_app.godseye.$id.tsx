import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, Keyboard, RefreshCw, Search } from "lucide-react";
import { getState, useStore } from "@/lib/mindprint/store";
import { factsOnlyMindprint } from "@/lib/mindprint/facts-only";
import { godsEyeBrain, godsEyeLock, godsEyeRehearsal } from "@/lib/mindprint/godseye-brain";
import { godsEyeArc, godsEyeLab, godsEyeMirror, godsEyePrint, godsEyeTide, godsEyeVoice } from "@/lib/mindprint/godseye-mind";
import { buildModel } from "@/lib/mindprint/model";
import { inferenceByKey, withInteraction } from "@/lib/mindprint/interaction-log";
import { withOutcome, withoutLastOutcome } from "@/lib/mindprint/learning";
import { updateProfile } from "@/components/mp/interaction-ledger";
import type { InteractionTool } from "@/lib/mindprint/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useRebuildAnalysis } from "@/components/mp/rebuild-analysis";
import { OmniDashboard } from "@/components/mp/omni-dashboard";
import { provenanceGraph } from "@/lib/mindprint/provenance";
import { ProofGraph } from "@/components/mp/omni/proof-graph";
import { BootOverlay, EvidenceMissing, Readout, ovButton } from "@/components/mp/omni/instrument";
import { ScreenWorkbench } from "@/components/mp/omni/screen-workbench";
import { OmniTabs } from "@/components/mp/omni/omni-tabs";
import { omniCoverage, quoteBank } from "@/lib/mindprint/omni-coverage";
import { inferMindprint, unitFromBank } from "@/lib/mindprint/omni-infer";

export type Screen = "lock" | "brain" | "rehearse" | "arc" | "print" | "lab" | "voice" | "tide" | "mirror";
type View = Screen | "all" | "proof";
const ALL: View[] = ["all", "proof", "lock", "brain", "rehearse", "arc", "print", "lab", "voice", "tide", "mirror"];
export const Route = createFileRoute("/_app/godseye/$id")({
  validateSearch: (s: Record<string, unknown>): { screen?: View } =>
    typeof s.screen === "string" && (ALL as string[]).includes(s.screen) ? { screen: s.screen as View } : {},
  head: () => ({ meta: [{ title: "Omni View — MINDPRINT" }, { name: "robots", content: "noindex" }] }),
  component: GodsEyePage,
});

const SCREENS: [View, string][] = [["all", "One View"], ["proof", "Proof"], ["lock", "Lock"], ["brain", "Brain"], ["rehearse", "Rehearse"], ["arc", "Arc"], ["print", "Print"], ["lab", "Lab"], ["voice", "Voice"], ["tide", "Tide"], ["mirror", "Mirror"]];
const LOG_TOOLS: InteractionTool[] = ["voice", "mirror", "lab", "rehearse", "tide"];

/** Omni View screens with this Mindprint's own records. The screen pages in
 * /gev hold no personal data; the gated app posts the records by same-origin
 * postMessage after a page asks for them. */
function GodsEyePage() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const [screen, setScreen] = useState<View>(search.screen ?? "all");
  const mp = useStore((s) => s.mindprints.find((m) => m.id === id));
  const all = useStore((s) => s.mindprints);
  const notes = useStore((s) => s.trailNotes);
  const [rev, setRev] = useState(0);
  // One View covers the app chrome by default so all nine instruments get the whole screen.
  const [immersive, setImmersive] = useState(true);
  const frame = useRef<HTMLIFrameElement>(null);
  // Every screen frame on the page (one in single view, nine in One View).
  const tiles = useRef(new Map<Screen, HTMLIFrameElement>());
  const ours = (src: MessageEventSource | null) => !!src && (src === frame.current?.contentWindow || [...tiles.current.values()].some(f => f.contentWindow === src));
  const oursRef = useRef(ours); oursRef.current = ours;
  const register = (el: HTMLIFrameElement | null, s: Screen) => { if (el) tiles.current.set(s, el); else tiles.current.delete(s); };
  const rebuild = useRebuildAnalysis();
  const navigate = useNavigate();
  const [rebuilding, setRebuilding] = useState(false);
  const rebuildingRef = useRef(false);
  const runRebuild = async () => {
    if (rebuildingRef.current) return;
    rebuildingRef.current = true; setRebuilding(true);
    const ok = await rebuild(id);
    rebuildingRef.current = false; setRebuilding(false);
    if (ok) setRev(r => r + 1);
    const after = ok ? getState().mindprints.find(m => m.id === id) : undefined;
    const n = after ? factsOnlyMindprint(after).dossier?.inferences?.length ?? 0 : 0;
    if (!ok) toast.error("Rebuild did not finish. Try again from the Mindprint page.");
    else if (n) toast.success("Analysis rebuilt: " + n + " cited hypotheses. Lab and Voice now use them.");
    else toast.warning("Rebuild finished, but the saved sources hold no quotes that support a hypothesis. Run Auto Research to add their own posts, talks or interviews, then rebuild.", { duration: 9000 });
  };
  const runRebuildRef = useRef(runRebuild);
  runRebuildRef.current = runRebuild;
  const live = useMemo(() => {
    if (!mp) return null;
    const model = buildModel(mp);
    return { ...godsEyeBrain(mp), lock: godsEyeLock(mp), rehearsal: godsEyeRehearsal(mp), arc: godsEyeArc(mp, notes ?? []), print: godsEyePrint(mp, model), lab: godsEyeLab(mp, all.filter(m => !m.demo)),
      voice: godsEyeVoice(mp), tide: godsEyeTide(mp), mirror: godsEyeMirror(model, mp), owner: !mp.demo,
      name: mp.subject.name || "this person", maxYear: new Date().getFullYear(), back: "/mindprints/" + id };
  }, [mp, all, notes, id]);
  // Screens write back to the shared learning loop. Same-origin, this frame only, bounded fields.
  useEffect(() => {
    if (!mp || mp.demo) return;
    const onLog = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !oursRef.current(e.source)) return;
      const d = e.data as Record<string, unknown> | null;
      if (!d || d.type !== "mp-gev-log") return;
      const keys = Array.isArray(d.keys) ? d.keys.filter((k): k is string => typeof k === "string" && k.length < 40).slice(0, 6) : [];
      if (d.action === "rebuild") { void runRebuildRef.current(); return; }
      if (d.action === "open") {
        if (d.view === "trail") void navigate({ to: "/mindprints/$id", params: { id }, search: { view: "trail" } });
        else if (d.view === "research") void navigate({ to: "/scan", search: { existing: id } });
        return;
      }
      if (d.action === "outcome" && typeof d.key === "string") {
        const key = d.key, f = inferenceByKey(mp, key);
        if (!f) return;
        if (d.result === "confirmed" || d.result === "refuted") {
          const result = d.result;
          updateProfile(id, m => withInteraction(withOutcome(m, f, result, "Logged in Omni View Lab"), { tool: "lab", kind: "outcome", text: f.claim, result: result === "confirmed" ? "landed" : "missed" }));
        } else if (d.result === "clear") updateProfile(id, m => withoutLastOutcome(m, key));
        return;
      }
      if (d.action === "tried" && typeof d.text === "string" && LOG_TOOLS.includes(d.tool as InteractionTool)) {
        updateProfile(id, m => withInteraction(m, { tool: d.tool as InteractionTool, kind: "tried", text: d.text as string, hypothesisKeys: keys, score: typeof d.score === "number" ? d.score : undefined }));
      }
    };
    window.addEventListener("message", onLog);
    return () => window.removeEventListener("message", onLog);
  }, [mp, id]);
  useEffect(() => {
    if (!live) return;
    const send = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !oursRef.current(e.source) || e.data?.type !== "mp-gev-ready") return;
      (e.source as Window).postMessage({ type: "mp-gev", live }, window.location.origin);
    };
    window.addEventListener("message", send);
    return () => window.removeEventListener("message", send);
  }, [live]);
  const reduce = useReducedMotion();
  const proof = useMemo(() => (mp ? provenanceGraph(mp, all.filter(m => !m.demo)) : null), [mp, all]);
  const coverage = useMemo(() => (mp ? omniCoverage(mp, buildModel(mp), notes ?? []) : null), [mp, notes]);
  const bank = useMemo(() => (mp ? quoteBank(mp) : []), [mp]);
  // Deterministic, labelled inferences from saved quotes. Display only: never written to the profile.
  const inference = useMemo(() => inferMindprint(bank.map(unitFromBank)), [bank]);
  const [loaded, setLoaded] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  // The boot overlay stays up for a short minimum so the switch is perceptible, never longer than the load.
  const shownAt = useRef(Date.now());
  const go = (v: View) => {
    setScreen(v); setLoaded(false); shownAt.current = Date.now();
    void navigate({ to: "/godseye/$id", params: { id }, search: v === "all" ? {} : { screen: v }, replace: true });
  };
  const goRef = useRef(go); goRef.current = go;
  const screenRef = useRef(screen); screenRef.current = screen;
  // Keyboard: 0 One View, P Proof, 1-9 the nine screens, [ and ] step through.
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.getAttribute("role") === "tab"))) return;
      const order = SCREENS.map(([v]) => v), i = order.indexOf(screenRef.current);
      let next: View | undefined;
      if (e.key === "0") next = "all";
      else if (e.key === "p" || e.key === "P") next = "proof";
      else if (/^[1-9]$/.test(e.key)) next = order[Number(e.key) + 1];
      else if (e.key === "]") next = order[(i + 1) % order.length];
      else if (e.key === "[") next = order[(i - 1 + order.length) % order.length];
      else if (e.key === "?") { setKeysOpen(o => !o); return; }
      if (next && next !== screenRef.current) { e.preventDefault(); goRef.current(next); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  if (!mp || !live || !coverage) return <div className="ov flex min-h-[calc(100dvh-4rem)]"><EvidenceMissing title="This Mindprint is not in your library."
    actions={<Link className={ovButton} to="/mindprints">Back to Mindprints</Link>}>Omni View only opens profiles saved under your access code.</EvidenceMissing></div>;
  const records = live.nodes.length - 2;
  const hyps = live.rehearsal?.hypotheses ?? 0;
  const infH = inference.hypotheses, infHp = infH.length ? Math.round(infH.reduce((a, h) => a + h.p, 0) / infH.length) : undefined;
  const loop = (mp.interactions ?? []).length, rules = live.voice?.rules.length ?? 0;
  const label = SCREENS.find(([k]) => k === screen)?.[1] ?? screen;
  // A screen whose page would only show its own empty notice gets the workbench instead.
  const payload: Partial<Record<Screen, unknown>> = { lab: live.lab, voice: live.voice, print: live.print, mirror: live.mirror, tide: live.tide, arc: live.arc };
  const empty = (s: Screen) => s in payload && !payload[s] && !coverage.screens[s].ok;
  const missing = Object.fromEntries((Object.keys(payload) as Screen[]).filter(empty).map(s => [s, coverage.screens[s]]));
  const actions = { onRebuild: () => void runRebuild(), rebuilding, go: (s: Screen | "proof") => go(s) };
  const research = <Link className={ovButton} to="/scan" search={{ existing: id }}><Search size={12} /> Add sources · Auto Research</Link>;
  const rebuildBtn = <button type="button" disabled={rebuilding} className={cn(ovButton, "border-[var(--ov-amber)]/60 text-[var(--ov-amber)]")} onClick={() => void runRebuild()}>
    <RefreshCw size={12} className={cn(rebuilding && !reduce && "animate-spin")} /> {rebuilding ? "Rebuilding…" : "Rebuild analysis"}</button>;
  const body = records <= 0
    ? <EvidenceMissing title="No source-traceable records yet." actions={research}>Omni View draws only from saved, identity-bound sources. Run Auto Research or add a source with their own words, then open Omni View again.</EvidenceMissing>
    : screen === "all" ? <OmniDashboard key={id + rev} mp={mp} live={live} register={register} coverage={coverage} proof={proof} bank={bank} inference={inference} missing={missing} onWorkbench={s => go(s)} rebuilding={rebuilding} onRebuild={() => void runRebuild()}
        onOpen={v => void (v === "trail" ? navigate({ to: "/mindprints/$id", params: { id }, search: { view: "trail" } }) : navigate({ to: "/scan", search: { existing: id } }))}
        onOutcome={(key, result) => { const f = inferenceByKey(mp, key); if (f) { updateProfile(id, m => withInteraction(withOutcome(m, f, result, "Logged in One View Lab"), { tool: "lab", kind: "outcome", text: f.claim, result: result === "confirmed" ? "landed" : "missed" })); toast.success(result === "confirmed" ? "Logged: it held. Scores updated." : "Logged: it did not hold. Scores updated."); } }} />
    : screen === "proof" ? (proof ? <ProofGraph graph={proof} name={mp.subject.name || "this person"} onOpenLab={() => go("lab")} />
      : <ScreenWorkbench mp={mp} screen="proof" cov={coverage.screens.proof} coverage={coverage} bank={bank} a={actions} />)
    : empty(screen) ? <ScreenWorkbench mp={mp} screen={screen} cov={coverage.screens[screen]} coverage={coverage} bank={bank} a={actions} />
    : <div className="relative flex flex-1 flex-col">
      <BootOverlay done={loaded} label={label} />
      <iframe ref={frame} key={id + screen + rev} allow="clipboard-write" title={"Omni View " + screen + " for " + mp.subject.name} src={"/gev/" + screen + ".html?live=1"}
        onLoad={() => setTimeout(() => setLoaded(true), reduce ? 0 : Math.max(250, 650 - (Date.now() - shownAt.current)))} className="w-full flex-1 border-0" style={{ minHeight: "calc(100dvh - 8rem)" }} />
    </div>;
  return <div className={cn("ov flex flex-col", screen === "all" ? (immersive ? "fixed inset-0 z-40 h-dvh" : "h-[calc(100dvh-4rem)]") : "min-h-[calc(100dvh-4rem)]")}>
    <header className="border-b border-[var(--ov-line)]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-2">
        <Link to="/mindprints/$id" params={{ id }} className="ov-mono inline-flex min-w-0 items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--ov-dim)] hover:text-white">
          <ArrowLeft size={14} /> <span className="truncate">{mp.subject.name}</span></Link>
        <span className="ov-mono flex items-center gap-2 text-[10px] uppercase tracking-[.22em] text-[var(--ov-cyan)]"><span className="ov-live-dot" aria-hidden /> Omni View · live</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {screen === "all" && <button type="button" onClick={() => setImmersive(v => !v)} className={ovButton}>{immersive ? "Exit full screen" : "Full screen"}</button>}
          <Readout label="Records" value={records} />
          <Readout label="Sources" value={live.sources} />
          <Readout label="Verbatim quotes" value={coverage.quotes.total} />
          {hyps > 0 || !infH.length ? <Readout label="Cited hypotheses" value={hyps} tone={hyps < 2 ? "amber" : "cyan"} text={hyps ? undefined : "Rebuild"} hint={hyps ? undefined : "No cited hypotheses yet: Rebuild analysis reads the saved sources again"} />
            : <Readout label="Hypotheses" value={infH.length} tone="amber" inferredP={infHp} hint={"Inferred from saved quotes, not confirmed: " + infH.map(h => h.code + " " + h.short + " " + h.p + "%").join(" · ") + ". Open Lab in One View for the verbatim quotes."} />}
          <Readout label="Learning loop" value={loop} tone={loop ? "amber" : "dim"} text={loop ? undefined : rules || infH.length ? "Ready · " + (rules || infH.length) + (rules ? " rules" : " drafts") : "Test a line"}
            hint={loop ? "Lines tried with this person and their outcomes" : "Nothing tried yet. Test a line in Voice or the chat, then say whether it landed, to start the learning loop"} />
          {hyps < 2 && records > 0 && rebuildBtn}
        </div>
      </div>
      <div className="flex items-center gap-2 px-4">
        <OmniTabs tabs={SCREENS} active={screen} onSelect={go} missing={k => k !== "all" && (k === "proof" ? !proof : !!missing[k])} reduce={!!reduce} />
        <button type="button" onClick={() => setKeysOpen(o => !o)} aria-expanded={keysOpen} aria-label="Keyboard shortcuts" className="hidden min-h-8 px-1.5 text-[var(--ov-dim)] hover:text-white sm:block"><Keyboard size={14} /></button>
      </div>
      {keysOpen && <p className="ov-mono border-t border-[var(--ov-line)] px-4 py-1.5 text-[10px] uppercase tracking-wider text-[var(--ov-dim)]">
        <kbd className="text-[var(--ov-cyan)]">0</kbd> One View · <kbd className="text-[var(--ov-cyan)]">P</kbd> Proof · <kbd className="text-[var(--ov-cyan)]">1–9</kbd> screens · <kbd className="text-[var(--ov-cyan)]">[ ]</kbd> previous / next · <kbd className="text-[var(--ov-cyan)]">← →</kbd> move between tabs · <kbd className="text-[var(--ov-cyan)]">Esc</kbd> close · <kbd className="text-[var(--ov-cyan)]">?</kbd> this help · amber dot = evidence missing</p>}
    </header>
    {screen !== "brain" && screen !== "all" && screen !== "proof" && !empty(screen) && <p className="px-4 py-1.5 text-[11px] text-[var(--ov-dim)] sm:hidden">Turn your phone sideways for a bigger view. Each screen shrinks to fit.</p>}
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={screen} className="relative flex min-h-0 flex-1 flex-col"
        initial={reduce ? { opacity: 0 } : { opacity: 0, clipPath: "inset(0 0 100% 0)" }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, clipPath: "inset(0 0 0% 0)", transitionEnd: { clipPath: "none" } }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, filter: "blur(2px)" }}
        transition={{ duration: reduce ? 0.12 : 0.38, ease: [0.4, 0, 0.2, 1] }}>
        {!reduce && <span className="ov-screen-scan" aria-hidden />}
        {body}
      </motion.div>
    </AnimatePresence>
  </div>;
}
