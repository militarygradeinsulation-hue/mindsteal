import { useMemo, useState } from "react";
import { Copy, Target, ChevronDown } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";

/** Owner-only sales preparation. Never treat a public biography as proof of private motives. */
export function SellToThemPanel({ mp, model }: { mp: Mindprint; model: Model }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const signals = useMemo(() => {
    const text = [mp.subject.headline, ...model.synthesis].join(" ").toLowerCase();
    return {
      systems: /system|automation|workflow|process|architecture|operation/.test(text),
      growth: /growth|revenue|sales|market|customer|commercial/.test(text),
      evidence: /evidence|data|proof|analyt|metric|measur/.test(text),
      people: /team|people|leadership|communication|collaboration/.test(text),
    };
  }, [mp.subject.headline, model.synthesis]);
  const angle = signals.systems
    ? "Find where decisions, handoffs and systems create operational friction."
    : signals.growth
      ? "Find where customer acquisition and delivery processes lose commercial value."
      : signals.people
        ? "Find where leadership communication and cross-team handoffs create avoidable delays."
        : "Start with a business friction hypothesis and validate it against their actual priorities.";
  const proof = signals.evidence ? "Bring a documented before-and-after metric or a source-backed diagnostic example." : "Bring a concrete workflow example and identify what still needs validation.";
  const evidence = mp.evidence.slice(0, 3);
  const subject = mp.subject.name || "this person";
  const draft = `I've been researching how decisions, people and operating systems interact inside businesses. One area worth examining at ${mp.subject.company || "your organization"} is where handoffs and decision ownership create unnecessary friction. Aetheris maps those connections to identify what is happening, what evidence supports it and what is worth fixing first. This is a research hypothesis, not a claim that we've confirmed a problem in your company.\n\nJoseph Toney | Aetheris Technology`;
  const copy = async () => { await navigator.clipboard.writeText(draft); setCopied(true); };
  return <section className="mt-5 border border-line bg-panel" aria-label="Sell to them">
    <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/5">
      <span className="flex items-center gap-2 font-semibold"><Target className="h-4 w-4 text-amber"/>Sell to them</span>
      <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}/>
    </button>
    {open && <div className="space-y-4 border-t border-line p-4 text-sm leading-6">
      <p className="text-fg-muted">Joseph Toney's Aetheris playbook for {subject}. This is a tailored preparation aid, not proof of buying intent or private preferences.</p>
      <div><h3 className="font-semibold text-amber">Lead with their business problem</h3><p>{angle}</p></div>
      <div><h3 className="font-semibold text-amber">How Joseph should approach</h3><p>Position Aetheris as business research and diagnostics, not a generic AI or marketing vendor. Lead with an operational hypothesis, then show how the Golden Report and Mindprint connect people, decisions, processes and systems. Offer a focused diagnostic before proposing a solution.</p></div>
      <div><h3 className="font-semibold text-amber">Match their observable communication</h3><p>{signals.evidence ? "Use concise, verifiable evidence and show the operating mechanism behind the result." : "Begin concisely with one concrete observation, then ask what evidence would change the conclusion."} Do not assume their personality, purchasing power, or preferred persuasion style.</p></div>
      <div><h3 className="font-semibold text-amber">Proof to bring</h3><p>{proof} Show the source, the suspected friction, its possible business impact, and the next step for verification. Do not invent ROI.</p></div>
      <div><h3 className="font-semibold text-amber">Validate before pitching</h3><p>Confirm their current role, ownership of the process, actual constraints, decision participants and whether the issue is a priority. Never treat missing evidence as a negative finding.</p></div>
      <div><h3 className="font-semibold text-amber">Observed evidence ({evidence.length} excerpts shown)</h3>
        {evidence.length ? <ul className="list-disc space-y-1 pl-5">{evidence.map((e,i) => <li key={i} className="break-words">{String(e.rawExcerpt || "").slice(0,240)}</li>)}</ul> : <p>No attributable excerpts available. This is a general Aetheris approach, not person-specific guidance.</p>}
      </div>
      <div><h3 className="font-semibold text-amber">Suggested first message</h3><p className="whitespace-pre-wrap rounded border border-line p-3">{draft}</p>
        <button type="button" onClick={() => void copy()} className="mt-2 inline-flex items-center gap-2 rounded border border-line px-3 py-2 hover:bg-white/5"><Copy className="h-4 w-4"/>{copied ? "Copied" : "Copy message"}</button>
      </div>
      <p className="text-xs text-fg-muted">Research-derived hypotheses only. This panel does not send messages or change the person's Mindprint.</p>
    </div>}
  </section>;
}
