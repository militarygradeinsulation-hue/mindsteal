import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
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

export type Screen = "lock" | "brain" | "rehearse" | "arc" | "print" | "lab" | "voice" | "tide" | "mirror";
type View = Screen | "all";
const ALL: View[] = ["all", "lock", "brain", "rehearse", "arc", "print", "lab", "voice", "tide", "mirror"];
export const Route = createFileRoute("/_app/godseye/$id")({
  validateSearch: (s: Record<string, unknown>): { screen?: View } =>
    typeof s.screen === "string" && (ALL as string[]).includes(s.screen) ? { screen: s.screen as View } : {},
  head: () => ({ meta: [{ title: "Omni View — MINDPRINT" }, { name: "robots", content: "noindex" }] }),
  component: GodsEyePage,
});

const SCREENS: [View, string][] = [["all", "One View"], ["lock", "Lock"], ["brain", "Brain"], ["rehearse", "Rehearse"], ["arc", "Arc"], ["print", "Print"], ["lab", "Lab"], ["voice", "Voice"], ["tide", "Tide"], ["mirror", "Mirror"]];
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
  if (!mp || !live) return <div className="p-8 text-sm text-fg-muted">This Mindprint is not in your library. <Link className="underline" to="/mindprints">Back to Mindprints</Link></div>;
  const records = live.nodes.length - 2;
  return <div className={cn("flex flex-col bg-black", screen === "all" ? (immersive ? "fixed inset-0 z-40 h-dvh" : "h-[calc(100dvh-4rem)]") : "min-h-[calc(100dvh-4rem)]")}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 text-xs">
      <Link to="/mindprints/$id" params={{ id }} className="inline-flex items-center gap-2 text-fg-muted hover:text-white"><ArrowLeft size={14} /> {mp.subject.name}</Link>
      <nav className="flex flex-wrap gap-1" aria-label="Omni View screens">
        {SCREENS.map(([k, label]) => <button key={k} type="button" aria-pressed={screen === k} onClick={() => setScreen(k)}
          className={cn("min-h-9 rounded-sm border px-3 font-mono text-[10px] uppercase tracking-wider", screen === k ? "border-cyan-300 bg-cyan-300 text-black" : "border-line text-fg-muted hover:text-white")}>{label}</button>)}
      </nav>
      {screen === "all" && <button type="button" onClick={() => setImmersive(v => !v)} className="min-h-9 rounded-sm border border-line px-3 font-mono text-[10px] uppercase tracking-wider text-fg-muted hover:text-white">{immersive ? "Exit full screen" : "Full screen"}</button>}
      <span className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-amber">{records} records · {live.sources} sources · {live.rehearsal?.hypotheses ?? 0} cited hypotheses · {(mp.interactions ?? []).length} in learning loop
        {(live.rehearsal?.hypotheses ?? 0) < 2 && <button type="button" disabled={rebuilding} className="min-h-8 rounded-sm border border-amber/60 px-2 text-amber disabled:opacity-50"
          onClick={() => void runRebuild()}>
          {rebuilding ? "Rebuilding…" : "Rebuild analysis for hypotheses"}</button>}
      </span>
    </div>
    {screen !== "brain" && screen !== "all" && <p className="px-4 py-1.5 text-[11px] text-fg-muted sm:hidden">Turn your phone sideways for a bigger view. Each screen shrinks to fit.</p>}
    {records > 0 && screen === "all" ? <OmniDashboard key={id + rev} mp={mp} live={live} register={register} rebuilding={rebuilding} onRebuild={() => void runRebuild()}
        onOpen={v => void (v === "trail" ? navigate({ to: "/mindprints/$id", params: { id }, search: { view: "trail" } }) : navigate({ to: "/scan", search: { existing: id } }))}
        onOutcome={(key, result) => { const f = inferenceByKey(mp, key); if (f) { updateProfile(id, m => withInteraction(withOutcome(m, f, result, "Logged in One View Lab"), { tool: "lab", kind: "outcome", text: f.claim, result: result === "confirmed" ? "landed" : "missed" })); toast.success(result === "confirmed" ? "Logged: it held. Scores updated." : "Logged: it did not hold. Scores updated."); } }} />
      : records > 0
      ? <iframe ref={frame} key={id + screen + rev} allow="clipboard-write" title={"Omni View " + screen + " for " + mp.subject.name} src={"/gev/" + screen + ".html?live=1"} className="w-full flex-1 border-0" style={{ minHeight: "calc(100dvh - 6.5rem)" }} />
      : <p className="p-8 text-sm text-fg-muted">No source-traceable records yet. Run Auto Research or add a source, then open Omni View again.</p>}
  </div>;
}
