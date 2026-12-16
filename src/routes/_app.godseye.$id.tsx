import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useStore } from "@/lib/mindprint/store";
import { godsEyeBrain, godsEyeLock, godsEyeRehearsal } from "@/lib/mindprint/godseye-brain";
import { cn } from "@/lib/utils";

type Screen = "lock" | "brain" | "rehearse";
export const Route = createFileRoute("/_app/godseye/$id")({
  validateSearch: (s: Record<string, unknown>): { screen?: Screen } =>
    s.screen === "lock" || s.screen === "rehearse" || s.screen === "brain" ? { screen: s.screen } : {},
  head: () => ({ meta: [{ title: "God's Eye — MINDPRINT" }, { name: "robots", content: "noindex" }] }),
  component: GodsEyePage,
});

const SCREENS: [Screen, string][] = [["lock", "01 Identity lock"], ["brain", "02 Brain"], ["rehearse", "03 Rehearse"]];

/** God's Eye screens with this Mindprint's own records. The screen pages in
 * /gev hold no personal data; the gated app posts the records by same-origin
 * postMessage after a page asks for them. */
function GodsEyePage() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const [screen, setScreen] = useState<Screen>(search.screen ?? "brain");
  const mp = useStore((s) => s.mindprints.find((m) => m.id === id));
  const frame = useRef<HTMLIFrameElement>(null);
  const live = useMemo(() => {
    if (!mp) return null;
    return { ...godsEyeBrain(mp), lock: godsEyeLock(mp), rehearsal: godsEyeRehearsal(mp), name: mp.subject.name || "this person", maxYear: new Date().getFullYear(), back: "/mindprints/" + id };
  }, [mp, id]);
  useEffect(() => {
    if (!live) return;
    const send = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== "mp-gev-ready") return;
      frame.current?.contentWindow?.postMessage({ type: "mp-gev", live }, window.location.origin);
    };
    window.addEventListener("message", send);
    return () => window.removeEventListener("message", send);
  }, [live]);
  if (!mp || !live) return <div className="p-8 text-sm text-fg-muted">This Mindprint is not in your library. <Link className="underline" to="/mindprints">Back to Mindprints</Link></div>;
  const records = live.nodes.length - 2;
  return <div className="flex min-h-[calc(100dvh-4rem)] flex-col bg-black">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2 text-xs">
      <Link to="/mindprints/$id" params={{ id }} className="inline-flex items-center gap-2 text-fg-muted hover:text-white"><ArrowLeft size={14} /> {mp.subject.name}</Link>
      <nav className="flex gap-1" aria-label="God's Eye screens">
        {SCREENS.map(([k, label]) => <button key={k} type="button" aria-pressed={screen === k} onClick={() => setScreen(k)}
          className={cn("min-h-9 rounded-sm border px-3 font-mono text-[10px] uppercase tracking-wider", screen === k ? "border-cyan-300 bg-cyan-300 text-black" : "border-line text-fg-muted hover:text-white")}>{label}</button>)}
      </nav>
      <span className="font-mono text-[10px] uppercase tracking-wider text-amber">{records} records · {live.sources} sources · {live.rehearsal?.hypotheses ?? 0} cited hypotheses</span>
    </div>
    {records > 0
      ? <iframe ref={frame} key={id + screen} title={"God's Eye " + screen + " for " + mp.subject.name} src={"/gev/" + screen + ".html?live=1"} className="w-full flex-1 border-0" style={{ minHeight: "calc(100dvh - 6.5rem)" }} />
      : <p className="p-8 text-sm text-fg-muted">No source-traceable records yet. Run Auto Research or add a source, then open God's Eye again.</p>}
  </div>;
}
