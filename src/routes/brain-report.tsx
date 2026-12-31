import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {ArrowLeft,Search} from "lucide-react";
import {BrainCodeDossier} from "@/components/mp/brain-code-dossier";
import {BrainCodeSearch} from "@/components/mp/brain-code-lookup";
import {clearBrainReport,peekBrainReport} from "@/lib/mindprint/brain-report-handoff";
import {supabase} from "@/integrations/supabase/client";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";

export const Route=createFileRoute("/brain-report")({
  ssr:false,
  head:()=>({meta:[
    {title:"Brain Code Intelligence Report | MINDPRINT"},
    {name:"description",content:"View an approved professional intelligence report."},
    {name:"robots",content:"noindex, nofollow, noarchive, nosnippet"},
    {name:"referrer",content:"no-referrer"}
  ]}),
  component:BrainReportPage,
});

function BrainReportPage(){
  const [report,setReport]=useState<BrainCodeReport|null>(()=>peekBrainReport());
  useEffect(()=>{
    clearBrainReport();window.scrollTo(0,0);
    const restore=(event:PageTransitionEvent)=>{if(event.persisted)setReport(null);};
    window.addEventListener("pageshow",restore);
    return()=>window.removeEventListener("pageshow",restore);
  },[]);
  useEffect(()=>{
    if(!report?.scope.startsWith("Private preview"))return;
    let active=true,ownerId:string|undefined;
    void supabase.auth.getSession().then(({data})=>{if(active){ownerId=data.session?.user.id;if(!ownerId)setReport(null);}});
    const {data}=supabase.auth.onAuthStateChange((event,session)=>{
      if(!active)return;
      if(!session||(ownerId&&ownerId!==session.user.id)||event==="SIGNED_OUT")setReport(null);
    });
    return()=>{active=false;data.subscription.unsubscribe();};
  },[report]);
  function reveal(next:BrainCodeReport){setReport(next);window.scrollTo(0,0);}
  function reset(){clearBrainReport();setReport(null);window.scrollTo(0,0);}
  return <div className="min-h-screen bg-[#080d14] text-white">
    <header className="sticky top-0 z-30 border-b border-white/15 bg-[#0b111a]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
        <Link to="/" hash="brain-code" className="flex min-h-10 items-center gap-3 text-white" aria-label="Return to Mindprint website">
          <span className="grid h-8 w-8 place-items-center border border-[#e0ad85] font-mono text-lg text-[#e0ad85]">M</span>
          <span><span className="block font-display text-sm tracking-widest">MINDPRINT</span><span className="block font-mono text-[9px] tracking-wider text-white/60">BY AETHERIS · BRAIN REPORT</span></span>
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {report&&<button type="button" onClick={reset} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#b98562]/50 px-3 py-2 text-xs font-semibold text-[#f0bb95]"><Search size={15}/>Another code</button>}
          <Link to="/" hash="brain-code" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs text-white/85"><ArrowLeft size={15}/>Back to website</Link>
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-[1500px] px-3 pb-12 pt-5 sm:px-6 sm:pt-8 lg:px-10">
      {report?<BrainCodeDossier standalone key={report.signature.key+report.signature.updatedAt} report={report}/>:<div className="mx-auto max-w-3xl">
        <h1 className="mb-4 text-xl font-semibold">Brain Code intelligence report</h1>
        <p className="mb-4 text-sm leading-relaxed text-white/70">Enter a code to open its report. For privacy, report data and access codes are not retained in the URL or saved in browser storage.</p>
        <BrainCodeSearch onResolved={reveal}/>
        <Link to="/" hash="brain-code-registration" className="mt-4 inline-block text-sm text-[#f0bb95] underline">Register your LinkedIn profile for a Brain Code</Link>
      </div>}
    </main>
  </div>;
}
