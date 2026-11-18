import type { Mindprint } from "@/lib/mindprint/types";
import { mindprintResearchFootprint } from "@/lib/mindprint/research-footprint";

const label = { saved_text: "Captured text", cited_page: "Cited page", profile_link: "Profile link only" } as const;

/** The research footprint is a separate evidence ledger from the behavioral
 * analysis. Linked profiles and indexed pages cannot inflate signal totals. */
export function ResearchFootprintPanel({ mp }: { mp: Mindprint }) {
  const data = mindprintResearchFootprint(mp);
  const verifiedChannels = data.channels.filter(channel => channel.savedTexts > 0).length;
  const missingChannels = data.channels.length - verifiedChannels;
  return <section aria-label="Research source footprint" className="ms-report-section border border-[#74533d] p-4 sm:p-6">
    <div className="eyebrow text-amber">Research pathways / Source provenance</div>
    <h2 className="mt-2 font-display text-2xl text-white">Where this intelligence comes from</h2>
    <p className="mt-2 max-w-3xl text-sm leading-relaxed text-fg-muted">
      Professional sources are grouped by publishing channel. Captured text can inform evidence;
      cited pages are research references, and profile links are identity pointers—not proof that a page was read.
    </p>
    <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
      {([
        ["Captured texts",data.savedTexts],
        ["Substantive texts",data.substantive],
        ["Additional cited references",data.citedPages],
        ["Independently retrieved domains",data.independentDomains],
      ] as const).map(([title,value])=><div key={title} className="border border-[#674a38] p-3">
        <div className="font-mono text-2xl text-[#dca578]">{value}</div>
        <div className="mt-1 font-mono text-[10px] uppercase tracking-wide text-fg-muted">{title}</div>
      </div>)}
    </div>
    <div className="mt-3 border-l-2 border-[#b88355] pl-3 text-xs leading-5 text-fg-muted">
      <strong className="text-white">{verifiedChannels} of {data.channels.length} publishing pathways have captured source text.</strong>
      {missingChannels ? " " + missingChannels + " pathway(s) have no verified readable text in this saved profile." : " All publishing pathways have verified text."}
      {" "}These are public-source coverage counts, not a guarantee that the person publishes in every category.
      {data.substantive < 3 && <p className="mt-2 text-[#dca578]">
        Limited source coverage: This is not yet a comprehensive public-web dossier.
        Run Auto Research · Web-wide on the person's profile, then regenerate the report.
        Do not interpret empty channels as evidence that the person has no presence there.
      </p>}
    </div>
    <div className="mt-4 grid gap-2 md:grid-cols-2">
      {data.channels.map(group => {
        const selected = data.records.filter(x=>x.channel===group.name);
        return <details key={group.name} className="min-w-0 border border-[#674a38] bg-black/20 p-3">
          <summary className="flex min-h-8 cursor-pointer items-center justify-between gap-2 text-sm">
            <span className="font-medium text-white">{group.name}</span>
            <span className="font-mono text-xs text-[#dca578]">{group.count ? group.savedTexts + " captured · " + (group.count - group.savedTexts) + " refs" : "Not verified"}</span>
          </summary>
          <div className="mt-2 space-y-2">
            {selected.length ? selected.map((item,i)=><div key={item.url+"|"+item.state+"|"+i}
              className="border-t border-[#674a38] pt-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-sm border border-[#8a5b36] px-1.5 py-0.5 font-mono text-[10px] text-[#dfaf83]">{label[item.state]}</span>
                {item.provenance && <span className="font-mono text-[10px] text-white/60">{item.provenance.replace("_"," ")}</span>}
                {item.evidenceCount > 0 && <span className="font-mono text-[10px] text-white/65">{item.evidenceCount} evidence</span>}
              </div>
              <a href={item.url} target="_blank" rel="noreferrer noopener" className="mt-1 block break-all text-[#dca578] underline hover:text-white">{item.title || item.url}</a>
            </div>) : <p className="text-xs text-fg-dim">No identity-matched captured source or cited reference is saved in this channel. This does not prove no public information exists.</p>}
          </div>
        </details>;
      })}
    </div>
    <p className="mt-3 text-xs text-fg-dim">
      {data.profileLinks} profile or platform link(s) are references only.
      Additional cited references exclude pages already stored as captured text. Verified identity matching and citation checks are performed separately;
      this display does not assert that all linked pages were downloaded or that two publishers are independent.
    </p>
  </section>;
}
