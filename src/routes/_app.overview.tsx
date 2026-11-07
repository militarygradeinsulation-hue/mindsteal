import { createFileRoute, Link } from "@tanstack/react-router";
import { Pin, Star, CalendarClock } from "lucide-react";
import { ConfidenceBadge, DemoBadge, Initials, PageHeader, Panel, PersonLink, Stat, btnGhost, btnPrimary, useAllModels } from "@/components/mp/kit";
import { useStore } from "@/lib/mindprint/store";
import { IntelligenceWorkspace } from "@/components/mp/intelligence-workspace";
import { HomepageBrain } from "@/components/mp/homepage-brain";
import InkOrbitFeatures from "@/components/ui/ink-orbit-features";

export const Route = createFileRoute("/_app/overview")({
  head: () => ({
    meta: [
      { title: "Overview — MINDPRINT Intelligence Console" },
      { name: "description", content: "Your Mindprints, evidence signals and upcoming meeting preparation." },
      { property: "og:title", content: "MINDPRINT Intelligence Console" },
      { property: "og:description", content: "Understand how someone communicates before you ever speak to them." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Overview,
});

function Overview() {
  const all = useAllModels();
  const reminders = useStore((s) => s.reminders);
  const settings = useStore((s) => s.settings);
  const briefs = useStore((s) => s.reports.length);
  const signals = all.reduce((s, x) => s + x.m.evidenceCount, 0);
  const avg = all.length ? Math.round(all.reduce((s, x) => s + x.m.overall.score, 0) / all.length) : 0;
  const recent = [...all].sort((a, b) => b.mp.updatedAt.localeCompare(a.mp.updatedAt));
  const pinned = all.filter((x) => x.mp.pinned || x.mp.favorite);

  return (
    <div>
      <PageHeader eyebrow="MINDPRINT / Digital Behavioral Forensics" title="Understand how someone communicates before you ever speak to them."
        actions={<><Link to="/company-mindprint" className={btnGhost}>Company Mindprint</Link><Link to="/search" className={btnGhost}>Ask across Mindprints</Link><Link to="/scan" className={btnPrimary}>New Mindprint</Link></>} />
      <HomepageBrain mp={recent[0]?.mp} model={recent[0]?.m} />
      {!settings.onboarded && (
        <div className="mb-6 flex flex-col items-start justify-between gap-3 rounded-md border border-amber/30 bg-amber/5 p-4 sm:flex-row sm:items-center">
          <div className="text-sm"><span className="font-medium text-amber">New here?</span> Three quick steps set up your workspace. Demo Mindprints are already loaded and clearly labeled.</div>
          <Link to="/onboarding" className={btnPrimary}>Start onboarding</Link>
        </div>
      )}
      <Link to="/council" className="mb-6 flex min-w-0 flex-col gap-2 rounded-lg border border-amber/60 bg-amber/5 p-5 hover:bg-amber/10 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><h2 className="text-lg font-semibold text-foreground">Intelligence Council</h2><p className="mt-1 text-sm text-fg-muted">Bring an idea. Choose up to five specialists or saved people and brainstorm together.</p></div>
        <span className="shrink-0 text-sm font-semibold text-amber">Open Intelligence Council &rarr;</span>
      </Link>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Mindprints" value={all.length} hint={`${all.filter((x) => x.mp.demo).length} demo`} />
        <Stat label="Evidence signals" value={signals} hint="Across all sources" />
        <Stat label="Avg confidence" value={avg} hint="Model confidence, not accuracy" />
        <Stat label="Meetings prepared" value={briefs + reminders.length} hint="Briefs + scheduled prep" />
      </div>

      <IntelligenceWorkspace models={all} />
      {all.length > 1 && <div className="mt-8 overflow-hidden rounded-xl border border-line">
        <InkOrbitFeatures theme="dark" brand="MINDPRINT" tag="The Method" title="*Signals* made legible"
          insights={{ title: "Recorded evidence by Mindprint", description: "Actual counts from saved profiles; no forecasts or predictions.", values: all.slice(-12).map(x => x.m.evidenceCount), forecastFrom: all.length - 1 }}
          integrations={{ title: "One traceable record", description: "Sources, observations, models and briefings in one investigative workflow.", tools: ["Sources", "Signals", "Model", "Brief"] }}
        />
      </div>}
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Panel title="Recent Mindprints" className="xl:col-span-2" action={<Link to="/mindprints" className="text-xs text-amber hover:underline">View all</Link>}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="eyebrow text-left"><th className="pb-3 font-normal">Subject</th><th className="pb-3 font-normal">Goal</th><th className="pb-3 pr-4 font-normal">Signals</th><th className="pb-3 font-normal">Confidence</th><th className="pb-3 font-normal">Updated</th></tr></thead>
              <tbody>
                {recent.map(({ mp, m }) => (
                  <tr key={mp.id} className="border-t border-line">
                    <td className="py-3"><div className="flex items-center gap-3"><Initials name={mp.subject.name} /><div><div className="flex items-center gap-2"><PersonLink mp={mp} />{mp.demo && <DemoBadge />}</div><div className="text-xs text-fg-dim">{mp.subject.role} · {mp.subject.company}</div></div></div></td>
                    <td className="py-3 text-fg-muted">{mp.goal}</td>
                    <td className="py-3 font-mono">{m.evidenceCount}</td>
                    <td className="py-3"><ConfidenceBadge score={m.overall.score} /></td>
                    <td className="py-3 font-mono text-xs text-fg-dim">{mp.updatedAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel title="Pinned targets">
            <div className="space-y-3">
              {pinned.map(({ mp, m }) => (
                <Link key={mp.id} to="/mindprints/$id" params={{ id: mp.id }} className="flex items-center gap-3 rounded-sm border border-line p-3 hover:border-amber/40">
                  <Initials name={mp.subject.name} />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{mp.subject.name}</div><div className="truncate text-xs text-fg-dim">{mp.subject.company}</div></div>
                  {mp.pinned ? <Pin className="h-3.5 w-3.5 text-amber" /> : <Star className="h-3.5 w-3.5 text-amber" />}
                  <ConfidenceBadge score={m.overall.score} compact />
                </Link>
              ))}
              {!pinned.length && <p className="text-sm text-fg-muted">Pin or favorite a Mindprint to keep it here.</p>}
            </div>
          </Panel>
          <Panel title="Upcoming preparation">
            <div className="space-y-3">
              {reminders.map((r) => {
                const x = all.find((a) => a.mp.id === r.mindprintId);
                return (
                  <div key={r.id} className="rounded-sm border border-line p-3">
                    <div className="flex items-center gap-2 font-mono text-[11px] text-amber"><CalendarClock className="h-3.5 w-3.5" />{new Date(r.at).toUTCString().slice(0, 22)}</div>
                    <div className="mt-1 text-sm">{r.title}</div>
                    {x && <div className="mt-2 flex gap-2"><Link to="/prep" search={{ mp: x.mp.id }} className="text-xs text-amber hover:underline">Open brief</Link><Link to="/simulator" search={{ mp: x.mp.id }} className="text-xs text-fg-muted hover:text-amber">Rehearse</Link></div>}
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
