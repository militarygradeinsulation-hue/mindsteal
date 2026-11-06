import { useMemo, useState } from "react";
import { ChevronDown, Copy, CheckCircle2, Megaphone } from "lucide-react";
import type { Mindprint } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { useStore } from "@/lib/mindprint/store";
import { buildSellToThem } from "@/lib/mindprint/sell-to-them";
import { buildMessageIntelligence } from "@/lib/mindprint/message-intelligence";

export function MessageIntelligencePanel({ mp, model }: { mp:Mindprint; model:Model }) {
  const state=useStore(s=>s);
  const [open,setOpen]=useState(false);
  const [selected,setSelected]=useState("linkedin");
  const [copied,setCopied]=useState(false);
  const intel=useMemo(()=>buildMessageIntelligence(mp,buildSellToThem(mp,model,state)),[mp,model,state]);
  const asset=intel.assets.find(a=>a.id===selected) ?? intel.assets[0];
  const copy=async()=>{try{await navigator.clipboard.writeText(asset.body);setCopied(true);}catch{setCopied(false);}};
  return <section className="mt-5 border border-line bg-panel" aria-label="Message intelligence">
    <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-white/5" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>
      <span className="flex items-center gap-2 font-semibold"><Megaphone className="h-4 w-4 text-amber"/>Message Intelligence</span>
      <ChevronDown className={`h-4 w-4 transition-transform ${open?"rotate-180":""}`}/>
    </button>
    {open&&<div className="space-y-5 border-t border-line p-4 text-sm leading-6">
      <p className="text-fg-muted">Standalone, problem-first messaging grounded in this Mindprint and linked company findings. Written in Joseph's direct voice, without invented company problems.</p>
      <p className="rounded border border-line p-3 text-xs text-fg-muted">{intel.evidenceStatus}</p>
      <div className="grid gap-3 md:grid-cols-2">{[
        ["1. Problem matching",intel.problem],["2. Systemic cause",intel.systemicCause],
        ["3. Failed-solution hypothesis",intel.failedSolutions],["4. Aetheris perspective",intel.authority],
      ].map(([label,body])=><div key={label} className="rounded border border-line p-3"><h3 className="font-semibold text-amber">{label}</h3><p>{body}</p></div>)}</div>
      <div><h3 className="font-semibold text-amber">Positioning</h3><p>{intel.positioning}</p></div>
      <div><h3 className="font-semibold text-amber">Content studio</h3>
        <div className="mt-2 flex flex-wrap gap-2">{intel.assets.map(a=><button key={a.id} type="button" onClick={()=>{setSelected(a.id);setCopied(false);}} aria-pressed={selected===a.id} className={`rounded border px-3 py-2 ${selected===a.id?"border-amber text-amber":"border-line hover:bg-white/5"}`}>{a.label}</button>)}</div>
        <div className="mt-3 rounded border border-line p-3"><p className="text-xs text-fg-muted">{asset.channel}</p><p className="mt-2 whitespace-pre-wrap">{asset.body}</p>
          <button type="button" onClick={()=>void copy()} className="mt-3 inline-flex items-center gap-2 rounded border border-line px-3 py-2 hover:bg-white/5">{copied?<CheckCircle2 className="h-4 w-4"/>:<Copy className="h-4 w-4"/>}{copied?"Copied":"Copy content"}</button>
        </div>
      </div>
      <div><h3 className="font-semibold text-amber">Audience and discovery audit</h3><div className="mt-2 grid gap-2 md:grid-cols-2">{intel.channelAudit.map(c=><div key={c.channel} className="rounded border border-line p-3"><strong>{c.channel}</strong><p className="text-xs">{c.audienceIntent}</p><p className="text-xs text-fg-muted">AI discovery: {c.aiDiscovery}</p><p className="text-xs text-fg-muted">Action: {c.nextAction}</p></div>)}</div></div>
      <details><summary className="cursor-pointer font-semibold text-amber">Evidence and publication checks</summary><ul className="list-disc pl-5 text-xs text-fg-muted">{intel.validation.map((v,i)=><li key={i}>{v}</li>)}</ul></details>
    </div>}
  </section>;
}
