import {useId,useMemo,useRef,useState} from "react";
import {Brain,Search,ArrowRight,ShieldCheck,BookOpen,CalendarDays,Quote,ExternalLink} from "lucide-react";
import {resolveBrainCode} from "@/lib/mindprint/brain-code.functions";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {BrainCodeRegistration} from "./brain-code-registration";
import {WebsiteIntelligenceBrain} from "./website-intelligence-brain";

const panel="min-w-0 rounded-xl border border-white/15 bg-[#0b111a]/95 p-4 sm:p-5";
const linkStyle="break-words text-[#f0bb95] underline underline-offset-2";
const action="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#e0ad85] bg-[#e0ad85] px-4 py-2 text-sm font-bold text-[#0b111a] hover:bg-[#f5c6a4] disabled:opacity-50";
const muted="text-sm leading-relaxed text-white/75";
const heading="text-lg font-semibold text-white";
const formatDate=(m:BrainCodeReport["timeline"][number])=>m.eventDate||m.period||m.sourceLinkedYear||"Date not established";

function Dossier({report}:{report:BrainCodeReport}){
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
  return <article className="mt-6 grid gap-4 text-white" aria-label="Brain Code intelligence report">
    <header className="rounded-2xl border border-[#b98562]/50 bg-gradient-to-br from-[#1e2c3b] to-[#0b1018] p-5 sm:p-8">
      <p className="font-mono text-xs uppercase tracking-widest text-[#e0ad85]">Human intelligence formula · {report.scope.startsWith("Private preview")?"Registration preview":report.shared?"Shared professional report":"Private workspace report"}</p>
      <h3 className="mt-2 break-words font-display text-3xl font-semibold sm:text-4xl">{report.identity.name}</h3>
      <p className="mt-2 text-base text-white/80">{[report.identity.role,report.identity.company].filter(Boolean).join(" · ")}</p>
      {report.identity.headline&&<p className="mt-2 max-w-3xl break-words text-sm leading-relaxed text-white/70">{report.identity.headline}</p>}
      {report.identity.profile&&<a className={linkStyle+" mt-2 inline-block text-sm"} href={report.identity.profile} target="_blank" rel="noreferrer noopener">Original professional profile <ExternalLink size={13} className="inline"/></a>}
      <div className="mt-5 break-all rounded-lg border border-[#b98562]/40 bg-black/30 p-4 font-mono text-base font-semibold text-[#ffe0c7] sm:text-xl">{report.signature.code}</div>
      <p className="mt-3 text-xs leading-relaxed text-white/65">Latest saved profile: {report.signature.updatedAt?report.signature.updatedAt.slice(0,10):"Not recorded"} · {report.scope}</p>
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{[[report.signature.terms.length,"Formula terms"],[report.sources.length,"Sources"],[report.evidence.length,"Passages"],[report.timeline.length,"Recorded entries"]].map(([n,label])=><div key={String(label)} className="rounded-lg border border-white/10 bg-black/20 p-3"><div className="font-mono text-2xl text-[#f0bb95]">{n}</div><div className="text-xs text-white/70">{label}</div></div>)}</div>
    </header>
    <nav className="flex flex-wrap gap-2 text-xs" aria-label="Brain Code report sections">{[["brain-visual","3D brain"],["brain-formula","Reasoning formula"],["brain-history","Background and chronology"],["brain-evidence","Evidence"],["brain-sources","Sources"]].map(([id,label])=><a className="rounded-md border border-white/15 bg-[#0c1520] px-3 py-2 text-white/90 hover:border-[#d39266]" key={id} href={"#"+anchor(id)}>{label}</a>)}</nav>
    <div id={anchor("brain-visual")} className="min-w-0 scroll-mt-24"><WebsiteIntelligenceBrain key={report.signature.key+report.signature.updatedAt} report={report}/></div>
    <section id={anchor("brain-formula")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}><Brain className="mr-2 inline text-[#e0ad85]" size={20}/>How the person describes their reasoning</h3>
      <p className={muted+" mt-2"}>Each term is supported by specific statements. The plus signs join documented themes; they do not prescribe an order or claim to measure brain activity.</p>
      {!report.signature.terms.length&&<p className="mt-4 text-sm text-white/70">No attributable reasoning statements establish a formula in this collection yet.</p>}
      <div className="mt-4 grid gap-3 md:grid-cols-2">{report.signature.terms.map(term=><div key={term.code} className="min-w-0 rounded-lg border border-[#b98562]/35 bg-[#14202c] p-4">
        <div className="flex items-start gap-3"><b className="rounded border border-[#e0ad85]/40 px-2 py-1 font-mono text-[#f0bb95]">{term.code}</b><div><h4 className="font-semibold">{term.label}</h4><p className="mt-1 text-sm leading-relaxed text-white/80">{term.description}</p></div></div>
        <details className="mt-3 rounded-lg border border-white/10 bg-black/20 p-3"><summary className="cursor-pointer text-sm font-semibold text-[#f0bb95]">Supporting statements ({term.proof.length})</summary>{term.proof.map(p=><blockquote key={p.id} className="mt-3 border-l-2 border-[#b98562] pl-3 text-sm leading-relaxed"><Quote size={12} className="mb-1 text-[#e0ad85]"/><p className="break-words">{p.passage}</p><footer className="mt-1 text-xs text-white/65">{sourceLink(p.source)} · {p.basis.replace("_"," ")} {p.captureDate?` · captured ${p.captureDate}`:""}</footer></blockquote>)}</details>
        <p className="mt-3 text-xs leading-relaxed text-white/75"><b className="text-[#e0ad85]">Next check:</b> {term.next}</p>
      </div>)}</div>
    </section>
    <section id={anchor("brain-history")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}><CalendarDays className="mr-2 inline text-[#e0ad85]" size={20}/>Professional background and chronological records</h3>
      <p className={muted+" mt-2"}>Confirmed event dates and source-linked dates are shown separately from unknown dates. A source capture date is not treated as a life event.</p>
      {report.summary&&<details className="mt-4 rounded-lg border border-white/15 p-3"><summary className="cursor-pointer font-semibold text-[#f0bb95]">Documented professional summary</summary><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/85">{report.summary}</p></details>}
      {!grouped.length&&<p className={muted+" mt-3"}>No dated or attributable professional entries are available in this collection.</p>}
      <div className="mt-4 space-y-3">{grouped.map(([year,events],index)=><details key={year} open={index===0&&year!=="Date not established"?true:undefined} className="rounded-lg border border-white/15 bg-[#121d29] p-3"><summary className="cursor-pointer font-semibold">{year} <span className="font-mono text-xs text-[#e0ad85]">({events.length})</span></summary><ol className="mt-3 space-y-3 border-l border-[#b98562]/50 pl-4">{events.map(m=><li key={m.id} className="rounded-lg border border-white/10 bg-[#0a1119] p-3"><p className="text-xs font-mono text-[#e0ad85]">{m.kind} · {formatDate(m)}{m.dateReview?.status==="role-context"?" · estimated role period":""}</p><h4 className="mt-1 break-words font-semibold">{m.title}</h4><p className={muted+" mt-1 break-words"}>{m.event}</p>{[["Stated reason",m.statedReason],["Context",m.context],["Alternatives",m.alternatives],["Outcome",m.outcome]].map(([label,value])=>value&&<p key={label} className="mt-2 break-words text-sm text-white/80"><b>{label}:</b> {value}</p>)}{m.dateReview&&<details className="mt-2 text-xs text-white/70"><summary className="cursor-pointer text-[#e0ad85]">Date basis · {m.dateReview.status}</summary><p className="mt-2">{m.dateReview.reason}</p>{m.dateReview.anchors.map((a,i)=><p key={i} className="mt-2 break-words">{a.year} · {sourceLink(a.source)} · “{a.quote}”</p>)}</details>}<p className="mt-2 text-xs text-white/65">{sourceLink(m.source)}{m.url&&<a className={linkStyle+" ml-2"} href={m.url} target="_blank" rel="noreferrer noopener">Source</a>}</p></li>)}</ol></details>)}</div>
    </section>
    {report.hypotheses.length>0&&<section className={panel}><h3 className={heading}>Interpretations to verify</h3><p className={muted+" mt-2"}>These are source-linked hypotheses, not established personal traits. Check supporting and contrary material before using them.</p><div className="mt-3 grid gap-2 md:grid-cols-2">{report.hypotheses.map((h,i)=><details key={i} className="rounded-md border border-white/15 bg-[#14202c] p-3"><summary className="cursor-pointer text-sm font-semibold">{h.lens}</summary><p className={muted+" mt-2"}>{h.interpretation}</p><p className="mt-2 text-xs text-white/65">Supporting records: {h.supporting.join(", ")}</p>{h.contrary.length>0&&<p className="mt-1 text-xs text-[#f0bb95]">Contrary records: {h.contrary.join(", ")}</p>}</details>)}</div></section>}
    <section id={anchor("brain-evidence")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}><BookOpen className="mr-2 inline text-[#e0ad85]" size={20}/>Evidence library</h3>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a statement, topic or source" aria-label="Search evidence" className="min-w-0 flex-1 rounded-lg border border-white/20 bg-[#080e17] px-3 py-2 text-sm"/><select aria-label="Evidence category" value={category} onChange={e=>setCategory(e.target.value)} className="rounded-lg border border-white/20 bg-[#080e17] px-3 py-2 text-sm"><option value="all">All topics</option>{categories.map(c=><option key={c}>{c}</option>)}</select></div>
      <p className="mt-2 text-xs text-white/60">{evidence.length} matching passages</p>
      <div className="mt-3 grid gap-2 md:grid-cols-2">{evidence.map(e=><article key={e.id} className="min-w-0 rounded-lg border border-white/10 bg-[#13202b] p-3"><div className="font-mono text-xs text-[#e0ad85]">{e.id} · {e.category}</div><p className="mt-2 break-words text-sm leading-relaxed">{e.passage}</p><p className="mt-2 text-xs text-white/65">{sourceLink(e.source)}</p></article>)}</div>
    </section>
    <section id={anchor("brain-sources")} className={panel+" scroll-mt-24"}>
      <h3 className={heading}>Source index</h3>
      <div className="mt-3 grid gap-2 md:grid-cols-2">{report.sources.map((s,i)=><article key={s.ref??i} className="rounded-lg border border-white/10 p-3 text-sm"><div className="break-words font-semibold">{sourceLink(s.ref)}</div><p className="mt-1 text-xs text-white/65">{s.type.replaceAll("_"," ")} · {s.basis.replaceAll("_"," ")} {s.captureDate?` · captured ${s.captureDate}`:""}</p></article>)}</div>
    </section>
    <p className="rounded-lg border border-white/15 bg-[#0d1721] p-4 text-xs leading-relaxed text-white/75"><ShieldCheck size={16} className="mr-2 inline text-[#e0ad85]"/>{report.limitation} Private conversations and sensitive personal records are excluded from homepage lookup.</p>
  </article>
}

export function BrainCodeLookup(){
  const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[locked,setLocked]=useState(false),[report,setReport]=useState<BrainCodeReport|null>(null);
  const resultRef=useRef<HTMLDivElement>(null),generation=useRef(0);
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();if(!code.trim()||busy)return;
    const request=++generation.current;setBusy(true);setReport(null);setError("");setLocked(false);
    try{
      const result=await resolveBrainCode({data:{code:code.trim()}});
      if(request!==generation.current)return;
      if(result.status==="ok"){setReport(result.report);setCode("");requestAnimationFrame(()=>resultRef.current?.scrollIntoView({block:"start"}));}
      else if(result.status==="locked"){setLocked(true);setError("This is a private workspace code (HIF1). To share a profile here without a sign-in, publish its website Brain Code (HIF2) from the profile, or register your own LinkedIn profile below.");}
      else setError("This Brain Code is not available. Check the complete code and confirm its owner has published it or has not revoked access.");
    }catch{if(request===generation.current)setError("Unable to load the report. Try again after checking your connection.");}finally{if(request===generation.current)setBusy(false);}
  };
  const clear=()=>{generation.current++;setCode("");setReport(null);setError("");setBusy(false);setLocked(false)};
  return <section id="brain-code" aria-labelledby="brain-code-title" className="mp-glass-section scroll-mt-24 border-y border-white/10 px-4 py-10 sm:px-6 md:px-8 md:py-14">
    <div className="rounded-2xl border border-[#b98562]/50 bg-gradient-to-br from-[#172636] via-[#101821] to-[#090d14] p-5 sm:p-8">
      <p className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest text-[#e0ad85]"><Brain size={20}/>Human intelligence formula</p>
      <h2 id="brain-code-title" className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Enter your Brain Code.</h2>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/80 sm:text-base">Explore the person behind the code. View documented reasoning, professional background, decisions, chronological records and the evidence behind the formula.</p>
      <form onSubmit={submit} className="mt-5">
        <label htmlFor="brain-code-input" className="block text-sm font-semibold">Brain Code</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row"><input id="brain-code-input" type="text" autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={440} value={code} onChange={e=>setCode(e.target.value)} placeholder="HIF2[EV+PR+RC+SA]:…" required className="min-w-0 flex-1 rounded-lg border border-white/25 bg-[#080e17] px-4 py-3 font-mono text-base text-white placeholder:text-white/45"/><button className={action} type="submit" disabled={busy||!code.trim()}><Search size={17}/>{busy?"Resolving…":"Reveal intelligence"}<ArrowRight size={15}/></button></div>
      </form>
      <p className="mt-3 text-xs leading-relaxed text-white/65"><ShieldCheck size={14} className="mr-1 inline"/>Website Brain Codes (HIF2) open their approved professional report without an account or workspace access code. Private workspace codes remain restricted.</p>
      {error&&<p role="alert" className="mt-3 rounded-lg border border-[#b98562]/40 bg-[#291f1b] p-3 text-sm text-white/90">{error}{locked&&<a href="/overview" className={linkStyle+" ml-2"}>Manage website codes</a>}</p>}
      {report&&<button type="button" className="mt-4 rounded border border-white/20 px-3 py-2 text-sm text-white/80" onClick={clear}>Clear report</button>}
    </div>
    <div ref={resultRef} className="scroll-mt-24">{report&&<Dossier key={report.signature.key+report.signature.updatedAt} report={report}/>}</div>
    <BrainCodeRegistration renderReport={next=><Dossier key={next.signature.key+next.signature.updatedAt} report={next}/>}/>
  </section>
}
