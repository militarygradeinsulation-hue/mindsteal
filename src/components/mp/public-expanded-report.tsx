import { useState, type ReactNode } from "react";
import { Fingerprint, ShieldAlert, CheckCircle2 } from "lucide-react";

type Citation={excerpt:string;source:string;sourceUrl?:string};
type Insight={label:string;finding:string;evidenceCount:number;citations:Citation[];confidence:string};
type Spectrum=Insight & {left:string;right:string;position:number;contraryCount:number};
type Friction={label:string;why:string;example:string;alternative:string;evidenceCount:number;citations:Citation[]};
export type DeepMindprintData={
  version:1;
  evidence:{signals:number;sourceCount:number;sourceTypes:string[];categories:{category:string;count:number}[];confidence:string;modelConfidenceScore:number|null};
  summary:string[];
  background?: {
    career:{title:string;organization:string;years:string;sourceUrl?:string}[];
    education:{school:string;detail:string;years:string;sourceUrl?:string}[];
    businesses:{name:string;relationship:string;sourceUrl?:string}[];
  };
  spectrum:Spectrum[];thinking:Insight[];trust:Insight[];proof:Insight[];leadership:Insight[];
  priorities:Insight[];decisions:Insight[];decisionFlow:{step:string;evidenceCount:number;citations:Citation[]}[];
  friction:Friction[];contradictions:{stated:string;observed:string;interpretation:string;evidenceCount:number;citations:Citation[]}[];
  questions:string[];language:{averageSentenceWords:number;readingComplexity:string;firstPersonRate:number;teamRate:number;numbersRate:number;questionRate:number;framing:string;recurringWords:{term:string;count:number}[]}|null;
  observedSamples:{category:string;excerpt:string;source:string;sourceUrl?:string}[];
  blindSpots:string[];improveEvidence:string[];caveat:string;
};
const tabs=["Overview","Communication","Decision making","Working together","Evidence"] as const;
type Tab=typeof tabs[number];
function QuoteEvidence({items}:{items:Citation[]}){
  if(!items.length)return null;
  return <details className="mt-3 rounded border border-[#634830] bg-black/30 p-3">
    <summary className="cursor-pointer text-xs font-semibold text-[#e4aa79]">Evidence excerpts ({items.length})</summary>
    {items.map((e,i)=><blockquote key={i} className="mt-3 break-words border-l-2 border-[#cc9168] pl-3 text-xs leading-6 text-white/80">
      “{e.excerpt}”<p className="mt-1 text-[#e4aa79]">Source: {e.source}</p>
      {e.sourceUrl&&<a className="break-all underline" rel="noopener noreferrer" target="_blank" href={e.sourceUrl}>Read source</a>}
    </blockquote>)}
  </details>;
}
function Section({title,note,children}:{title:string;note?:string;children:ReactNode}){
 return <section className="rounded-xl border border-[#554031] bg-[#171413] p-4 sm:p-5">
   <h3 className="text-lg font-bold">{title}</h3>
   {note&&<p className="mt-1 text-xs leading-6 text-white/60">{note}</p>}
   <div className="mt-4">{children}</div>
 </section>;
}
function InsightCards({items,empty="Not established from available evidence."}:{items:Insight[];empty?:string}){
 return items.length?<div className="grid gap-3 sm:grid-cols-2">
   {items.map((x,i)=><article key={i} className="rounded border border-[#53402f] bg-black/30 p-4">
     <div className="flex flex-wrap justify-between gap-2">
       <strong className="text-sm text-[#f1bc8e]">{x.label}</strong>
       <span className="text-[11px] text-white/60">{x.evidenceCount} evidence signals</span>
     </div>
     <p className="mt-2 text-sm leading-6 text-white/85">{x.finding}</p>
     <p className="mt-2 text-[11px] text-white/50">Source confidence: {x.confidence} · not behavioral certainty</p>
     <QuoteEvidence items={x.citations}/>
   </article>)}
 </div>:<p className="text-sm text-white/60">{empty}</p>;
}
export function DeepMindprintReport({data}:{data:DeepMindprintData}){
  const [tab,setTab]=useState<Tab>("Overview");
  const catMax=Math.max(1,...data.evidence.categories.map(c=>c.count));
  const lenses=[
    ["Communication",data.spectrum.length,data.spectrum[0]?.finding],
    ["Thinking",data.thinking.length,data.thinking[0]?.label],
    ["Decisions",data.decisions.length,data.decisions[0]?.finding],
    ["Trust",data.trust.length,data.trust[0]?.label],
    ["Priorities",data.priorities.length,data.priorities[0]?.label],
    ["Leadership",data.leadership.length,data.leadership[0]?.label],
  ] as const;
  return <section data-testid="deep-mindprint-report" aria-label="Expanded Mindprint intelligence" className="mt-6 min-w-0 text-white">
    <header className="rounded-xl border border-[#805738] bg-[#1f1915] p-5 sm:p-6">
      <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-[#edb58b]">
        <Fingerprint className="size-4"/> MINDPRINT / EXPANDED RESEARCH
      </p>
      <h2 className="mt-3 text-2xl font-bold leading-tight sm:text-3xl">Beyond the profile. Into the patterns.</h2>
      <p className="mt-2 text-sm leading-7 text-white/75">
        How they present ideas, make decisions, communicate priorities and may experience friction.
        Interpretations are anchored to the professional evidence actually available.
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          [data.evidence.signals,"Language signals"],
          [data.evidence.sourceCount,"Sources reviewed"],
          [data.evidence.categories.length,"Evidence categories"],
          [data.evidence.confidence,"Evidence confidence"],
        ].map(([v,label])=><div key={label} className="rounded border border-[#70513b] bg-black/30 p-3">
          <strong className="block break-words text-xl text-[#edb68b]">{v}</strong>
          <span className="mt-1 block text-[10px] uppercase tracking-wide text-white/65">{label}</span>
        </div>)}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-white/55">These are measures of available source evidence, not scored personality traits or predictions.</p>
    </header>
    <nav aria-label="Expanded Mindprint report sections" className="mt-4 flex flex-wrap gap-2">
      {tabs.map(t=><button key={t} type="button" aria-pressed={tab===t}
        onClick={()=>setTab(t)} className={"min-h-10 rounded-lg border px-3 py-2 text-xs font-semibold "+
          (tab===t?"border-[#e3aa80] bg-[#d8a079] text-black":"border-[#694b37] bg-[#171413] text-white/80")}>
        {t}</button>)}
    </nav>
    {!data.evidence.signals&&<div role="status" className="mt-5 rounded-lg border border-[#8c6744] bg-[#2e2119] p-4 text-sm leading-7 text-[#eebc91]">
      This scan did not retrieve enough professional writing to establish behavior patterns.
      A URL alone cannot provide them. Add a permitted About section, posts or work samples.
    </div>}
    <div className="mt-5 grid gap-4">
    {tab==="Overview"&&<>
      <Section title="Executive intelligence readout" note="Evidence-based interpretations; validate working preferences with the person">
        {data.summary.length?<ol className="space-y-2">{data.summary.map((x,i)=><li key={i} className="flex gap-3 rounded border border-[#4d382b] bg-black/25 p-3 text-sm leading-6">
          <span className="font-mono text-[#e7aa78]">{String(i+1).padStart(2,"0")}</span>{x}
        </li>)}</ol>:<p className="text-sm text-white/65">No reliable summary yet; the available source text was insufficient.</p>}
      </Section>
      {data.background && (data.background.career.length + data.background.education.length + data.background.businesses.length > 0) &&
        <Section title="Documented professional background" note="Specific roles, programs and affiliations from cited public or authorized sources. The details are source claims, not independently confirmed employment records.">
          <div className="grid gap-4 sm:grid-cols-2">
            {data.background.career.length > 0 && <div>
              <h4 className="text-sm font-semibold text-[#e8b68e]">Career and responsibilities</h4>
              <ul className="mt-2 space-y-2">{data.background.career.map((item,i) =>
                <li key={i} className="rounded border border-[#60432f] bg-black/30 p-3 text-xs leading-6">
                  <span className="block font-semibold text-white">{item.title} · {item.organization}</span>
                  {item.years && <span className="text-white/65">{item.years} · </span>}
                  {item.sourceUrl?.startsWith("https://") && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#e8b68e] underline underline-offset-4">Cited record</a>}
                </li>)}</ul>
            </div>}
            {data.background.education.length > 0 && <div>
              <h4 className="text-sm font-semibold text-[#e8b68e]">Education</h4>
              <ul className="mt-2 space-y-2">{data.background.education.map((item,i) =>
                <li key={i} className="rounded border border-[#60432f] bg-black/30 p-3 text-xs leading-6">
                  <span className="block font-semibold text-white">{item.school}</span>
                  {item.detail && <span className="text-white/65">{item.detail} · </span>}
                  {item.years && <span className="text-white/65">{item.years} · </span>}
                  {item.sourceUrl?.startsWith("https://") && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-[#e8b68e] underline underline-offset-4">Cited record</a>}
                </li>)}</ul>
            </div>}
            {data.background.businesses.length > 0 && <div className="sm:col-span-2">
              <h4 className="text-sm font-semibold text-[#e8b68e]">Documented affiliations</h4>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">{data.background.businesses.map((item,i) =>
                <li key={i} className="rounded border border-[#60432f] bg-black/30 p-3 text-xs leading-6">
                  <span className="block font-semibold text-white">{item.name}</span>
                  <span className="text-white/65">{item.relationship}</span>
                  {item.sourceUrl?.startsWith("https://") && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-2 text-[#e8b68e] underline underline-offset-4">Cited record</a>}
                </li>)}</ul>
            </div>}
          </div>
        </Section>}
      <Section title="Six-lens intelligence map" note="Each lens contains only themes supported in the sample">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{lenses.map(([name,count,detail],i)=><div key={name} className="rounded-lg border border-[#60432f] bg-black/30 p-4">
          <span className="font-mono text-xs text-[#e0a777]">{String(i+1).padStart(2,"0")}</span>
          <strong className="mt-2 block">{name}</strong>
          <p className="mt-2 min-h-12 text-sm leading-6 text-white/70">{count?detail:"Not established from this sample"}</p>
          <div className="mt-3 flex items-center justify-between border-t border-[#4a382a] pt-3 text-xs text-white/60">
            {count} supported dimensions <CheckCircle2 className={"size-4 "+(count?"text-[#e0a777]":"text-white/30")}/>
          </div>
        </div>)}</div>
      </Section>
      <Section title="Where their words concentrate" note="Signal counts from actual writing, not personality or competency ratings">
        {data.evidence.categories.length?<div className="grid gap-3 sm:grid-cols-2">{data.evidence.categories.map(c=><div key={c.category}>
          <div className="flex justify-between text-xs capitalize"><span>{c.category}</span><span className="text-white/60">{c.count} signals</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#554034]">
            <div className="h-full rounded-full bg-[#d8a079]" style={{width:(c.count/catMax*100)+"%"}}/>
          </div>
        </div>)}</div>:<p className="text-sm text-white/65">No source-backed categories detected.</p>}
      </Section>
      <Section title="Thinking signals"><InsightCards items={data.thinking}/></Section>
    </>}
    {tab==="Communication"&&<>
      <Section title="Communication architecture" note="Relative balance in sampled writing. No fixed trait is inferred.">
        {data.spectrum.length?<div className="space-y-5">{data.spectrum.map(s=><div key={s.label}>
          <div className="flex justify-between gap-2 text-xs font-semibold"><span>{s.left}</span><span>{s.right}</span></div>
          <div role="img" aria-label={s.label+" sample position "+s.position+" out of 100"}
            className="relative mt-2 h-3 rounded-full bg-gradient-to-r from-[#7e4e32] via-[#64584c] to-[#e4ab7d]">
            <div className="absolute top-1/2 size-5 -translate-y-1/2 rounded-full border-2 border-black bg-white"
              style={{left:"calc("+s.position+"% - 10px)"}}/>
          </div>
          <p className="mt-2 text-xs leading-6 text-white/70">{s.finding} · {s.evidenceCount} supporting / {s.contraryCount} contrasting samples</p>
          <QuoteEvidence items={s.citations}/>
        </div>)}</div>:<p className="text-sm text-white/65">Need additional attributable language for the communication spectrum.</p>}
      </Section>
      <Section title="Language fingerprint" note="Statistics describe the submitted sentences only">
        {data.language?<><p className="text-sm leading-6 text-white/75">{data.language.framing}</p>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [data.language.averageSentenceWords,"Words per sentence"],
              [data.language.firstPersonRate+"%","I / my language"],
              [data.language.teamRate+"%","We / team language"],
              [data.language.numbersRate+"%","Numbers referenced"],
            ].map(([v,l])=><div key={l} className="rounded border border-[#654831] bg-black/30 p-3">
              <strong className="text-xl text-[#efba8e]">{v}</strong><p className="mt-2 text-[11px] text-white/65">{l}</p>
            </div>)}
          </div>
          <p className="mt-3 text-xs text-white/65">Reading style: {data.language.readingComplexity}. Questions occur in {data.language.questionRate}% of sampled sentences.</p>
          <div className="mt-4 flex flex-wrap gap-2">{data.language.recurringWords.map(w=><span key={w.term} className="rounded-full border border-[#634831] px-3 py-1 text-xs">{w.term} <b className="text-[#efba8e]">{w.count}</b></span>)}</div>
        </>:<p className="text-sm text-white/65">Writing sample unavailable.</p>}
      </Section>
      <Section title="Thinking dimensions"><InsightCards items={data.thinking}/></Section>
    </>}
    {tab==="Decision making"&&<>
      <Section title="Decision process evidence" note="Only stages explicitly found in sampled language are shown">
        {data.decisionFlow.length?<div className="flex flex-wrap gap-2">{data.decisionFlow.map((s,i)=><div key={i} className="rounded-lg border border-[#8c5e38] bg-black/25 p-3 text-center text-sm">
          <strong>{s.step}</strong><p className="mt-1 text-[11px] text-white/60">{s.evidenceCount} signals</p>
        </div>)}</div>:<p className="text-sm text-white/65">A decision sequence cannot be established yet.</p>}
      </Section>
      <Section title="How choices are described"><InsightCards items={data.decisions}/></Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Trust cues"><InsightCards items={data.trust}/></Section>
        <Section title="Preferred kinds of proof"><InsightCards items={data.proof}/></Section>
      </div>
    </>}
    {tab==="Working together"&&<>
      <Section title="Expressed priorities"><InsightCards items={data.priorities}/></Section>
      <Section title="Leadership and collaboration"><InsightCards items={data.leadership}/></Section>
      <Section title="Potential communication friction" note="Illustrative situations to test in conversation, not actual interpersonal problems">
        {data.friction.length?<div className="grid gap-3">{data.friction.map((f,i)=><article key={i} className="rounded border border-[#654731] bg-black/30 p-4">
          <h4 className="font-semibold text-[#efba8e]">{f.label}</h4><p className="mt-2 text-sm leading-6">{f.why}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded bg-[#382220] p-3 text-xs leading-6"><b className="text-[#f0b4a0]">Could create friction</b><p>{f.example}</p></div>
            <div className="rounded bg-[#303020] p-3 text-xs leading-6"><b className="text-[#efd6a1]">Try instead</b><p>{f.alternative}</p></div>
          </div><QuoteEvidence items={f.citations}/>
        </article>)}</div>:<p className="text-sm text-white/65">No source-backed friction hypotheses yet.</p>}
      </Section>
      <Section title="Questions to ask this person">
        {data.questions.length?<ol className="space-y-3">{data.questions.map((q,i)=><li key={i} className="flex gap-3 text-sm leading-6">
          <span className="font-mono text-[#e0a778]">{String(i+1).padStart(2,"0")}</span>{q}
        </li>)}</ol>:<p className="text-sm text-white/65">Ask directly about preferred communication, collaboration and decision practices.</p>}
      </Section>
      {data.contradictions.length>0&&<Section title="Possible tensions to clarify" note="Not accusations or established contradictions">
        {data.contradictions.map((x,i)=><div key={i} className="mb-4 border-l-2 border-[#ce9061] pl-3 text-sm leading-6">
          <strong>{x.stated}</strong><p>{x.observed}</p><p className="text-white/60">{x.interpretation}</p><QuoteEvidence items={x.citations}/>
        </div>)}
      </Section>}
    </>}
    {tab==="Evidence"&&<>
      <Section title="Evidence atlas" note="Original public or explicitly user-provided passages">
        {data.observedSamples.length?<div className="grid gap-3">{data.observedSamples.map((e,i)=><blockquote key={i} className="rounded border border-[#604330] bg-black/30 p-4">
          <span className="text-xs uppercase tracking-wide text-[#edb482]">{e.category}</span>
          <p className="mt-2 text-sm leading-7">“{e.excerpt}”</p>
          <p className="mt-2 text-xs text-white/60">{e.source}</p>
          {e.sourceUrl&&<a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-[#edb482] underline">Open original source</a>}
        </blockquote>)}</div>:<p className="text-sm text-white/65">No suitable original evidence excerpts were found.</p>}
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="What remains unknown">
          <ul className="space-y-3">{data.blindSpots.map((x,i)=><li key={i} className="flex gap-2 text-sm leading-6"><ShieldAlert className="mt-1 size-4 shrink-0 text-[#dea579]"/>{x}</li>)}</ul>
        </Section>
        <Section title="How to improve the analysis">
          <ul className="space-y-3">{data.improveEvidence.map((x,i)=><li key={i} className="flex gap-2 text-sm leading-6"><CheckCircle2 className="mt-1 size-4 shrink-0 text-[#dea579]"/>{x}</li>)}</ul>
        </Section>
      </div>
    </>}
    </div>
    <p className="mt-5 rounded border border-[#60432f] p-4 text-xs leading-6 text-white/65">{data.caveat}</p>
  </section>;
}
