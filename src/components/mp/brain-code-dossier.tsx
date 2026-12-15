import {useId,useMemo,useState} from "react";
import {Brain,ShieldCheck,BookOpen,CalendarDays,Quote,ExternalLink} from "lucide-react";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {WebsiteIntelligenceBrain} from "./website-intelligence-brain";

const panel="min-w-0 rounded-xl border border-white/15 bg-[#0b111a]/95 p-4 sm:p-5";
const linkStyle="break-words text-[#f0bb95] underline underline-offset-2";
const muted="text-sm leading-relaxed text-white/75";
const heading="text-lg font-semibold text-white";
const formatDate=(m:BrainCodeReport["timeline"][number])=>m.eventDate||m.period||m.sourceLinkedYear||"Date not established";

export function BrainCodeDossier({report,standalone=false}:{report:BrainCodeReport;standalone?:boolean}){
  const sectionId=useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const anchor=(section:string)=>"brain-report-"+sectionId+"-"+section;
  const [query,setQuery]=useState(""),[category,setCategory]=useState("all");
  const categories=useMemo(()=>[...new Set(report.evidence.map(e=>e.category))].sort(),[report.evidence]);
  const evidence=useMemo(()=>report.evidence.filter(e=>(category==="all"||e.category===category)&&(!query.trim()||(e.passage+" "+e.category+" "+e.source).toLowerCase().includes(query.trim().toLowerCase()))),[report.evidence,category,query]);
  const grouped=useMemo(()=>{
    const groups=new Map<string,BrainCodeReport["timeline"]>();
    for(const event of report.timeline){
      const label=(event.eventDate||event.sourceLinkedYear||event.period||"").match(/\b(?:19|20)\d{2}\b/)?.[0]||"Date not established";
      const current=groups.get(label)??[];current.push(event);groups.set(label,current);
    }
    return [...groups.entries()].sort(([a],[b])=>a==="Date not established"?1:b==="Date not established"?-1:a.localeCompare(b));
  },[report.timeline]);
  const sourceLink=(ref?:string)=>{
    const source=report.sources.find(s=>s.ref===ref);
    if(!source)return ref?<span>{ref}</span>:null;
    return source.url?<a className={linkStyle} href={source.url} target="_blank" rel="noreferrer noopener">{source.ref} · {source.name}<ExternalLink size={11} className="ml-1 inline"/></a>:<span>{source.ref} · {source.name}</span>;
  };
  return <article className="grid min-w-0 gap-5 text-white" aria-label="Brain Code intelligence report">
    <header className="rounded-2xl border border-[#b98562]/50 bg-gradient-to-br from-[#1e2c3b] to-[#0b1018] p-5 sm:p-8">
      <p className="font-mono text-xs uppercase tracking-widest text-[#e0ad85]">Human intelligence formula · {report.scope.startsWith("Private preview")?"Registration preview":report.shared?"Shared professional report":"Private workspace report"}</p>
      {standalone?<h1 className="mt-2 break-words font-display text-3xl font-semibold sm:text-5xl">{report.identity.name}</h1>:<h3 className="mt-2 break-words font-display text-3xl font-semibold sm:text-4xl">{report.identity.name}</h3>}
      <p className="mt-2 text-base text-white/80">{[report.identity.role,report.identity.company].filter(Boolean).join(" · ")}</p>
      {report.identity.headline&&<p className="mt-2 max-w-3xl break-words text-sm leading-relaxed text-white/70">{report.identity.headline}</p>}
      {report.identity.profile&&<a className={linkStyle+" mt-2 inline-block text-sm"} href={report.identity.profile} target="_blank" rel="noreferrer noopener">Original professional profile <ExternalLink size={13} className="inline"/></a>}
      <div className="mt-5 break-all rounded-lg border border-[#b98562]/40 bg-black/30 p-4 font-mono text-base font-semibold text-[#ffe0c7] sm:text-xl">{report.signature.code}</div>
      <p className="mt-3 text-xs leading-relaxed text-white/65">Latest saved profile: {report.signature.updatedAt?report.signature.updatedAt.slice(0,10):"Not recorded"} · {report.scope}</p>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{[[report.signature.terms.length,"Formula terms"],[report.sources.length,"Sources"],[report.evidence.length,"Passages"],[report.timeline.length,"Recorded entries"]].map(([n,label])=><div key={String(label)} className="rounded-lg border border-white/10 bg-black/20 p-3"><div className="font-mono text-2xl text-[#f0bb95]">{n}</div><div className="text-xs text-white/70">{label}</div></div>)}</div>
    </header>
    <nav className="flex gap-2 overflow-x-auto rounded-xl border border-white/10 bg-[#0b111a] p-2 text-xs" aria-label="Brain Code report sections">{[["brain-visual","3D brain"],["brain-formula","Reasoning formula"],["brain-history","Background and chronology"],["brain-evidence","Evidence"],["brain-sources","Sources"]].map(([id,label])=><a className="shrink-0 rounded-md border border-white/15 bg-[#0c1520] px-3 py-3 font-semibold text-white/90 hover:border-[#d39266]" key={id} href={"#"+anchor(id)}>{label}</a>)}</nav>
    <div id={anchor("brain-visual")} className="min-w-0 scroll-mt-24"><WebsiteIntelligenceBrain key={report.signature.key+report.signature.updatedAt} report={report}/></div>
    <section id={anchor("brain-formula")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}><Brain className="mr-2 inline text-[#e0ad85]" size={20}/>How the person describes their reasoning</h3>
      <p className={muted+" mt-2"}>Each term is supported by specific statements. The plus signs join documented themes; they do not prescribe an order or claim to measure brain activity.</p>
      {!report.signature.terms.length&&<p className="mt-4 text-sm text-white/70">No attributable reasoning statements establish a formula in this collection yet.</p>}
      <div className="mt-4 grid gap-3 md:grid-cols-2">{report.signature.terms.map(term=><div key={term.code} className="min-w-0 rounded-lg border border-[#b98562]/35 bg-[#14202c] p-4">
        <div className="flex items-start gap-3"><b className="rounded border border-[#e0ad85]/40 px-2 py-1 font-mono text-[#f0bb95]">{term.code}</b><div><h4 className="font-semibold">{term.label}</h4><p className="mt-1 text-sm leading-relaxed text-white/80">{term.description}</p></div></div>
        <section className="mt-3 rounded-lg border border-white/10 bg-black/20 p-3"><h5 className="text-sm font-semibold text-[#f0bb95]">Supporting statements ({term.proof.length})</h5>{term.proof.map(p=><blockquote key={p.id} className="mt-3 border-l-2 border-[#b98562] pl-3 text-sm leading-relaxed"><Quote size={12} className="mb-1 text-[#e0ad85]"/><p className="break-words">{p.passage}</p><footer className="mt-1 text-xs text-white/65">{sourceLink(p.source)} · {p.basis.replace("_"," ")} {p.captureDate?` · captured ${p.captureDate}`:""}</footer></blockquote>)}</section>
        <p className="mt-3 text-xs leading-relaxed text-white/75"><b className="text-[#e0ad85]">Next check:</b> {term.next}</p>
      </div>)}</div>
    </section>
    <section id={anchor("brain-history")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}><CalendarDays className="mr-2 inline text-[#e0ad85]" size={20}/>Professional background and chronological records</h3>
      <p className={muted+" mt-2"}>Confirmed event dates and source-linked dates are shown separately from unknown dates. A source capture date is not treated as a life event.</p>
      {report.summary&&<section className="mt-4 rounded-lg border border-white/15 p-3"><h4 className="font-semibold text-[#f0bb95]">Documented professional summary</h4><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/85">{report.summary}</p></section>}
      {!grouped.length&&<p className={muted+" mt-3"}>No dated or attributable professional entries are available in this collection.</p>}
      <div className="mt-4 space-y-3">{grouped.map(([year,events])=><section key={year} className="rounded-lg border border-white/15 bg-[#121d29] p-3"><h4 className="text-base font-semibold">{year} <span className="font-mono text-xs text-[#e0ad85]">({events.length})</span></h4><ol className="mt-3 space-y-3 border-l border-[#b98562]/50 pl-4">{events.map(m=><li key={m.id} className="rounded-lg border border-white/10 bg-[#0a1119] p-3"><p className="text-xs font-mono text-[#e0ad85]">{m.kind} · {formatDate(m)}{m.dateReview?.status==="role-context"?" · estimated role period":""}</p><h4 className="mt-1 break-words font-semibold">{m.title}</h4><p className={muted+" mt-1 break-words"}>{m.event}</p>{[["Stated reason",m.statedReason],["Context",m.context],["Alternatives",m.alternatives],["Outcome",m.outcome]].map(([label,value])=>value&&<p key={label} className="mt-2 break-words text-sm text-white/80"><b>{label}:</b> {value}</p>)}{m.dateReview&&<div className="mt-2 rounded-md border border-white/10 p-3 text-xs text-white/70"><h5 className="font-semibold text-[#e0ad85]">Date basis · {m.dateReview.status}</h5><p className="mt-2">{m.dateReview.reason}</p>{m.dateReview.anchors.map((a,i)=><p key={i} className="mt-2 break-words">{a.year} · {sourceLink(a.source)} · “{a.quote}”</p>)}</div>}<p className="mt-2 text-xs text-white/65">{sourceLink(m.source)}{m.url&&<a className={linkStyle+" ml-2"} href={m.url} target="_blank" rel="noreferrer noopener">Source</a>}</p></li>)}</ol></section>)}</div>
    </section>
    {report.hypotheses.length>0&&<section className={panel}><h3 className={heading}>Interpretations to verify</h3><p className={muted+" mt-2"}>These are source-linked hypotheses, not established personal traits. Check supporting and contrary material before using them.</p><div className="mt-3 grid gap-2 md:grid-cols-2">{report.hypotheses.map((h,i)=><section key={i} className="rounded-md border border-white/15 bg-[#14202c] p-3"><h4 className="text-sm font-semibold">{h.lens}</h4><p className={muted+" mt-2"}>{h.interpretation}</p><p className="mt-2 text-xs text-white/65">Supporting records: {h.supporting.join(", ")}</p>{h.contrary.length>0&&<p className="mt-1 text-xs text-[#f0bb95]">Contrary records: {h.contrary.join(", ")}</p>}</section>)}</div></section>}
    <section id={anchor("brain-evidence")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}><BookOpen className="mr-2 inline text-[#e0ad85]" size={20}/>Evidence library</h3>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a statement, topic or source" aria-label="Search evidence" className="min-w-0 flex-1 rounded-lg border border-white/20 bg-[#080e17] px-3 py-2 text-sm"/></div><div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Evidence category">{["all",...categories].map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>setCategory(c)} className={"rounded-md border px-3 py-2 text-xs font-medium "+(category===c?"border-[#e0ad85] bg-[#3a291d] text-[#ffe0c7]":"border-white/15 bg-[#13202b] text-white/80")}>{c==="all"?"All topics":c}</button>)}</div>
      <p className="mt-2 text-xs text-white/60">{evidence.length} matching passages</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2">{evidence.map(e=><article key={e.id} className="min-w-0 rounded-lg border border-white/10 bg-[#13202b] p-3"><div className="font-mono text-xs text-[#e0ad85]">{e.id} · {e.category}</div><p className="mt-2 break-words text-sm leading-relaxed">{e.passage}</p><p className="mt-2 text-xs text-white/65">{sourceLink(e.source)}</p></article>)}</div>
    </section>
    <section id={anchor("brain-sources")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}>Source index</h3>
      <div className="mt-3 grid gap-2 md:grid-cols-2">{report.sources.map((s,i)=><article key={s.ref??i} className="rounded-lg border border-white/10 p-3 text-sm"><div className="break-words font-semibold">{sourceLink(s.ref)}</div><p className="mt-1 text-xs text-white/65">{s.type.replaceAll("_"," ")} · {s.basis.replaceAll("_"," ")} {s.captureDate?` · captured ${s.captureDate}`:""}</p></article>)}</div>
    </section>
    <p className="rounded-lg border border-white/15 bg-[#0d1721] p-4 text-xs leading-relaxed text-white/75"><ShieldCheck size={16} className="mr-2 inline text-[#e0ad85]"/>{report.limitation} Private conversations and sensitive personal records are excluded from website lookup.</p>
  </article>
}

