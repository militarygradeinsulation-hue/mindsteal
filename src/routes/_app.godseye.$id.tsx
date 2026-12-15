import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { ArrowLeft } from "lucide-react";
import { useStore } from "@/lib/mindprint/store";
import { godsEyeBrain } from "@/lib/mindprint/godseye-brain";

export const Route = createFileRoute("/_app/godseye/$id")({
  head: () => ({ meta: [{ title: "God's Eye Brain — MINDPRINT" }, { name: "robots", content: "noindex" }] }),
  component: GodsEyePage,
});

/** The God's Eye brain screen with this Mindprint's own records. The screen
 * page holds no personal data; the gated app sends it the records by
 * same-origin postMessage after the page asks for them. */
function GodsEyePage() {
  const { id } = Route.useParams();
  const mp = useStore((s) => s.mindprints.find((m) => m.id === id));
  const frame = useRef<HTMLIFrameElement>(null);
  const live = useMemo(() => {
    if (!mp) return null;
    const data = godsEyeBrain(mp);
    return { ...data, name: mp.subject.name || "this person", maxYear: new Date().getFullYear(), back: "/mindprints/" + id };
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
  return <div className="flex min-h-[calc(100dvh-4rem)] flex-col bg-black">
    <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2 text-xs">
      <Link to="/mindprints/$id" params={{ id }} className="inline-flex items-center gap-2 text-fg-muted hover:text-white"><ArrowLeft size={14} /> {mp.subject.name}</Link>
      <span className="font-mono text-[10px] uppercase tracking-wider text-amber">God's Eye brain · {live.nodes.length - 2} records from {live.sources} sources</span>
    </div>
    {live.nodes.length > 2
      ? <iframe ref={frame} key={id} title={"God's Eye brain of " + mp.subject.name} src="/gev/brain.html?live=1" className="w-full flex-1 border-0" style={{ minHeight: "calc(100dvh - 6.5rem)" }} />
      : <p className="p-8 text-sm text-fg-muted">No source-traceable records yet. Run Auto Research or add a source, then open God's Eye again.</p>}
  </div>;
}
