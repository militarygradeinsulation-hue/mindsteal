import { useMemo, useState } from "react";
import { Copy, Target, ChevronDown, CheckCircle2 } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { useStore } from "@/lib/mindprint/store";
import { buildSellToThem } from "@/lib/mindprint/sell-to-them";

export function SellToThemPanel({ mp, model }: { mp: Mindprint; model: Model }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const state = useStore(s => s);
  const strategy = useMemo(() => buildSellToThem(mp, model, state), [mp, model, state]);
  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(label); }
    catch { setCopied(null); }
  };
  return <section className="mt-5 border border-line bg-panel" aria-label="Sell to them">
    <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open}
      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/5">
      <span className="flex items-center gap-2 font-semibold"><Target className="h-4 w-4 text-amber"/>Sell to them</span>
      <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}/>
    </button>
    {open && <div className="space-y-5 border-t border-line p-4 text-sm leading-6">
      <div><h3 className="font-semibold text-amber">Joseph's approach to {strategy.person}</h3>
        <p className="text-fg-muted">{strategy.fit}</p>
      </div>
      <div><h3 className="font-semibold text-amber">Problem first</h3><p>{strategy.openingProblem}</p></div>
      <div><h3 className="font-semibold text-amber">How to communicate in their way</h3><p>{strategy.communication}</p><p className="mt-1 text-xs text-fg-muted">{strategy.whyThisPerson}</p></div>
      <div><h3 className="font-semibold text-amber">Why Joseph can credibly lead this conversation</h3>
        <ul className="list-disc space-y-1 pl-5">{strategy.josephAdvantage.map((v,i)=><li key={i}>{v}</li>)}</ul>
      </div>
      {strategy.personMemories.length > 0 && <div><h3 className="font-semibold text-amber">Saved memory for this person</h3>
        <p className="text-xs text-fg-muted">Owner-entered context, not independent verification.</p>
        <ul className="list-disc pl-5">{strategy.personMemories.map((v,i)=><li key={i}>{v}</li>)}</ul></div>}
      {strategy.commercialFindings.length > 0 && <div><h3 className="font-semibold text-amber">Linked Golden Report findings</h3>
        {strategy.commercialFindings.map((f,i)=><article key={i} className="mt-2 border-l-2 border-amber pl-3">
          <p className="font-medium">{f.title} <span className="text-xs text-fg-muted">({f.verified ? "report-marked verified" : "hypothesis"})</span></p>
          <p>{f.summary}</p><p className="text-xs text-fg-muted">Source: {f.source}</p>
        </article>)}</div>}
      <div><h3 className="font-semibold text-amber">Evidence behind the approach</h3>
        {strategy.supportingEvidence.length ? strategy.supportingEvidence.map((e,i)=><article key={i} className="mt-2 border-l-2 border-line pl-3">
          <p>{e.excerpt}</p><p className="text-xs text-fg-muted">{e.url ? <a href={e.url} target="_blank" rel="noreferrer" className="underline">{e.source}</a> : e.source}</p>
        </article>) : <p className="text-fg-muted">No attributable excerpts. Avoid making person-specific claims until research is available.</p>}
      </div>
      <div><h3 className="font-semibold text-amber">Discovery and qualification</h3>
        <ul className="list-disc pl-5">{strategy.discovery.map((v,i)=><li key={i}>{v}</li>)}</ul>
      </div>
      <div><h3 className="font-semibold text-amber">Likely objections to prepare for (not predicted objections)</h3>
        {strategy.objections.map((v,i)=><p key={i} className="mt-2"><strong>{v.concern}</strong> {v.response}</p>)}
      </div>
      <div><h3 className="font-semibold text-amber">Offer and next step</h3><p>{strategy.offer}</p></div>
      <div><h3 className="font-semibold text-amber">Validate before making claims</h3>
        <ul className="list-disc pl-5">{strategy.validation.map((v,i)=><li key={i}>{v}</li>)}</ul>
      </div>
      <div><h3 className="font-semibold text-amber">Messages in Joseph's voice</h3>
        {strategy.messages.map(message=><div key={message.label} className="mt-3 rounded border border-line p-3">
          <h4 className="font-medium">{message.label}</h4>
          <p className="mt-2 whitespace-pre-wrap">{message.text}</p>
          <button type="button" onClick={() => void copy(message.text,message.label)}
            className="mt-3 inline-flex items-center gap-2 rounded border border-line px-3 py-2 hover:bg-white/5">
            {copied===message.label ? <CheckCircle2 className="h-4 w-4"/> : <Copy className="h-4 w-4"/>}
            {copied===message.label ? "Copied" : "Copy message"}
          </button>
        </div>)}
      </div>
      <p className="text-xs text-fg-muted">{strategy.caveat}</p>
    </div>}
  </section>;
}
