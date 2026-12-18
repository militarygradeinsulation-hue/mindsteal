import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Logo } from "@/components/mp/shell";
import { btnGhost, btnPrimary } from "@/components/mp/kit";
import { setState } from "@/lib/mindprint/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Get started — MINDPRINT" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "description", content: "Set up MINDPRINT in three steps." },
      { property: "og:title", content: "Get started with MINDPRINT" },
      { property: "og:description", content: "Choose your use case, connect sources and create your first Mindprint." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Onboarding,
});

const USES = ["Sales & business development", "Recruiting", "Partnerships", "Executive meeting prep", "Investor relations", "Research & understanding"];
const SOURCES = ["Paste LinkedIn content", "Upload profile export", "Public web (Firecrawl)", "CRM (HubSpot / Salesforce)", "Meeting transcripts"];

function Onboarding() {
  const [step, setStep] = useState(0);
  const [use, setUse] = useState<string>();
  const [srcs, setSrcs] = useState<string[]>(["Paste LinkedIn content"]);
  const nav = useNavigate();
  const finish = (sample: boolean) => {
    setState((s) => ({ ...s, settings: { ...s.settings, onboarded: true, useCase: use } }));
    nav({ to: "/scan", search: sample ? { sample: 1 } : {} });
  };
  return (
    <div className="min-h-screen bg-background forensic-grid">
      <header className="px-6 py-5"><Logo /></header>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <div className="mb-8 flex gap-2">{[0, 1, 2].map((i) => <div key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-amber" : "bg-panel-3")} />)}</div>
        <div className="eyebrow mb-2 text-amber">Step {step + 1} of 3</div>
        {step === 0 && (<>
          <h1 className="font-display text-3xl font-light">What do you use MINDPRINT for?</h1>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">{USES.map((u) => <button key={u} onClick={() => setUse(u)} className={cn("rounded-sm border p-4 text-left text-sm", use === u ? "border-amber bg-amber/10" : "border-line-strong hover:border-amber/50")}>{u}</button>)}</div>
        </>)}
        {step === 1 && (<>
          <h1 className="font-display text-3xl font-light">Connect or import sources</h1>
          <p className="mt-2 text-sm text-fg-muted">Choose how evidence will arrive. Connectors can be linked later in Integrations; manual input always works.</p>
          <div className="mt-6 space-y-2">{SOURCES.map((s) => <label key={s} className="flex items-center gap-3 rounded-sm border border-line-strong p-3 text-sm"><input type="checkbox" className="accent-[var(--amber)]" checked={srcs.includes(s)} onChange={() => setSrcs((x) => x.includes(s) ? x.filter((y) => y !== s) : [...x, s])} />{s}</label>)}</div>
        </>)}
        {step === 2 && (<>
          <h1 className="font-display text-3xl font-light">Create your first Mindprint</h1>
          <p className="mt-2 text-sm text-fg-muted">Start with a fictional sample profile to see the full pipeline, or bring your own evidence.</p>
          <div className="mt-6 flex flex-wrap gap-3"><button className={btnPrimary} onClick={() => finish(true)}>Use sample profile</button><button className={btnGhost} onClick={() => finish(false)}>Start blank scan</button></div>
        </>)}
        <div className="mt-10 flex justify-between">
          {step > 0 ? <button className={btnGhost} onClick={() => setStep(step - 1)}>Back</button> : <Link to="/overview" className={btnGhost}>Skip</Link>}
          {step < 2 && <button className={btnPrimary} disabled={step === 0 && !use} onClick={() => setStep(step + 1)}>Continue</button>}
        </div>
      </main>
    </div>
  );
}
