import {lazy,Suspense,useEffect,useRef,useState} from "react";
import {useNavigate} from "@tanstack/react-router";
import {Brain,Search,ArrowRight,ShieldCheck} from "lucide-react";
import {resolveBrainCode} from "@/lib/mindprint/brain-code.functions";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {stageBrainReport} from "@/lib/mindprint/brain-report-handoff";
import {BrainCodeRegistration} from "./brain-code-registration";

const Dossier=lazy(()=>import("./brain-code-dossier").then(m=>({default:m.BrainCodeDossier})));
const linkStyle="break-words text-[#f0bb95] underline underline-offset-2";
const action="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#e0ad85] bg-[#e0ad85] px-4 py-2 text-sm font-bold text-[#0b111a] hover:bg-[#f5c6a4] disabled:opacity-50";

export function BrainCodeSearch({onResolved}:{onResolved:(report:BrainCodeReport)=>void}){
  const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[locked,setLocked]=useState(false);
  const generation=useRef(0);
  useEffect(()=>()=>{generation.current++;},[]);
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();if(!code.trim()||busy)return;
    const request=++generation.current;setBusy(true);setError("");setLocked(false);
    try{
      const result=await resolveBrainCode({data:{code:code.trim()}});
      if(request!==generation.current)return;
      if(result.status==="ok"){setCode("");onResolved(result.report);}
      else if(result.status==="locked"){setLocked(true);setError("This is a private workspace code (HIF1). To share a profile here without a sign-in, publish its website Brain Code (HIF2) from the profile, or register your own LinkedIn profile below.");}
      else setError("This Brain Code is not available. Check the complete code and confirm its owner has published it or has not revoked access.");
    }catch{if(request===generation.current)setError("Unable to load the report. Try again after checking your connection.");}finally{if(request===generation.current)setBusy(false);}
  };
  return <div className="rounded-2xl border border-[#b98562]/50 bg-gradient-to-br from-[#172636] via-[#101821] to-[#090d14] p-5 sm:p-8">
      <p className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest text-[#e0ad85]"><Brain size={20}/>Human intelligence formula</p>
      <h2 id="brain-code-title" className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Enter your Brain Code.</h2>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/80 sm:text-base">Open a dedicated intelligence report with the interactive brain, documented reasoning, professional background, chronology and supporting sources.</p>
      <form onSubmit={submit} className="mt-5">
        <label htmlFor="brain-code-input" className="block text-sm font-semibold">Brain Code</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row"><input id="brain-code-input" type="text" autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={440} value={code} onChange={e=>setCode(e.target.value)} placeholder="HIF2[EV+PR+RC+SA]:…" required className="min-w-0 flex-1 rounded-lg border border-white/25 bg-[#080e17] px-4 py-3 font-mono text-base text-white placeholder:text-white/45"/><button className={action} type="submit" disabled={busy||!code.trim()}><Search size={17}/>{busy?"Resolving…":"Reveal intelligence"}<ArrowRight size={15}/></button></div>
      </form>
      <p className="mt-3 text-xs leading-relaxed text-white/65"><ShieldCheck size={14} className="mr-1 inline"/>Website Brain Codes (HIF2) open their approved professional report without an account or workspace access code. Private workspace codes remain restricted.</p>
      {error&&<p role="alert" className="mt-3 rounded-lg border border-[#b98562]/40 bg-[#291f1b] p-3 text-sm text-white/90">{error}{locked&&<a href="/overview" className={linkStyle+" ml-2"}>Manage website codes</a>}</p>}
    </div>

}

export function BrainCodeLookup(){
  const navigate=useNavigate();
  function openReport(report:BrainCodeReport){
    stageBrainReport(report);
    void navigate({to:"/brain-report"});
  }
  return <section id="brain-code" aria-labelledby="brain-code-title" className="mp-glass-section scroll-mt-24 border-y border-white/10 px-4 py-10 sm:px-6 md:px-8 md:py-14">
    <BrainCodeSearch onResolved={openReport}/>
    <BrainCodeRegistration renderReport={next=><Suspense fallback={<p role="status" className="p-4 text-sm text-white/75">Preparing your report…</p>}><Dossier key={next.signature.key+next.signature.updatedAt} report={next}/></Suspense>}/>
  </section>;
}
