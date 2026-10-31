import { Fingerprint, Network, ShieldCheck } from "lucide-react";
import type { QuickMindmap } from "@/lib/mindprint/embed-mindmap";

/** Same compact, source-aware visualization on the public homepage and embed. */
export function PublicQuickMindmap({ map }: { map: QuickMindmap }) {
  return <section className="space-y-4 border border-[#875736] bg-[#0d0b0a] p-4" aria-label="Quick professional mindmap">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[.1em] text-[#e5a978]">
        <Network size={16} />Quick Mindmap
      </div>
      <span className="font-mono text-[10px] text-white/60">{map.sources} sources · {map.signals} signals</span>
    </div>
    <div className="mx-auto flex max-w-xs flex-col items-center text-center">
      <div className="w-full border border-[#ac7149] bg-[#25170f] px-4 py-3">
        <Fingerprint className="mx-auto text-[#e9ae82]" size={19}/>
        <div className="mt-2 truncate text-sm font-semibold">{map.name}</div>
        <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-[#e2a277]">Professional evidence</div>
      </div>
      <div className="h-5 w-px bg-[#a16b47]" aria-hidden="true"/>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {map.nodes.map(n => <div key={n.id} className="relative border border-[#583d2c] bg-[#18120f] px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-mono text-[11px] font-bold uppercase text-[#e6a976]">{n.label}</h4>
          <span className="shrink-0 text-[10px] text-white/55">{n.evidenceCount} citations</span>
        </div>
        <p className="mt-2 text-xs leading-5 text-white/75">{n.detail}</p>
        {n.source && <p className="mt-2 text-[10px] text-white/55">
          {n.sourceUrl ? <a href={n.sourceUrl} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 hover:text-[#e6a976]">{n.source}</a> : n.source}
        </p>}
      </div>)}
    </div>
    <p className="flex items-start gap-2 text-[11px] leading-5 text-white/60">
      <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[#e6a976]" />
      Map labels describe the available professional language, not a psychological diagnosis or a reliable prediction.
    </p>
  </section>;
}
