import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { Logo } from "@/components/mp/shell";
import { MeetingBrief } from "@/components/mp/brief";
import { buildModel } from "@/lib/mindprint/model";
import { hydrateStore, useStore } from "@/lib/mindprint/store";

export const Route = createFileRoute("/brief/$token")({
  head: () => ({
    meta: [
      { title: "Shared Meeting Brief — MINDPRINT" },
      { name: "description", content: "Read-only MINDPRINT meeting brief." },
      { property: "og:title", content: "MINDPRINT shared brief" },
      { property: "og:description", content: "A read-only, evidence-backed meeting brief." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Shared,
});

function Shared() {
  const { token } = Route.useParams();
  useEffect(() => { hydrateStore(); }, []);
  const share = useStore((s) => s.shares.find((x) => x.token === token));
  const mp = useStore((s) => s.mindprints.find((m) => m.id === share?.mindprintId));
  const m = useMemo(() => (mp ? buildModel(mp) : null), [mp]);
  return (
    <div className="min-h-screen bg-background px-4 py-8 forensic-grid">
      <div className="mx-auto mb-6 flex max-w-4xl items-center justify-between"><Logo /><span className="rounded-sm border border-line-strong px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-fg-muted">Read-only link</span></div>
      {mp && m ? <MeetingBrief mp={mp} m={m} /> : (
        <div className="mx-auto max-w-lg rounded-md border border-line bg-panel p-8 text-center text-sm text-fg-muted">This briefing link is unavailable. Links are workspace-scoped in local demo mode and resolve once a shared backend is connected.</div>
      )}
    </div>
  );
}
