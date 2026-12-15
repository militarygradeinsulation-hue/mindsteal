import {createFileRoute} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {ArrowLeft,Brain,Search} from "lucide-react";
import {BrainCodeDossier} from "@/components/mp/brain-code-dossier";
import {peekBrainCodeReport,clearBrainCodeHandoff} from "@/lib/mindprint/brain-code-handoff";

export const Route=createFileRoute("/brain-report")({
  ssr:false,
  head:()=>({meta:[
    {title:"Brain Code intelligence report | Mindprint"},
    {name:"robots",content:"noindex,nofollow,noarchive"},
    {name:"referrer",content:"no-referrer"},
  ]}),
  component:BrainReportPage,
});

function BrainReportPage(){
  const [report,setReport]=useState(()=>peekBrainCodeReport());
  useEffect(()=>{
    clearBrainCodeHandoff();
    window.scrollTo({top:0,left:0});
    // A report is not persisted across a refresh or a browser back/forward
    // cache restore. A fresh lookup must enforce the current access grant.
    const hide=(e:PageTransitionEvent)=>{if(e.persisted)setReport(null)};
    window.addEventListener("pagehide",hide);
    window.addEventListener("pageshow",hide);
    return()=>{window.removeEventListener("pagehide",hide);window.removeEventListener("pageshow",hide);};
  },[]);
  return <main className="mp-bc-page min-h-screen bg-[#080d14] text-white">
    <header className="sticky top-0 z-40 border-b border-white/15 bg-[#0a1019]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3"><Brain className="shrink-0 text-[#e0ad85]" size={24}/><div className="min-w-0"><p className="font-display text-lg font-semibold tracking-wide">MINDPRINT</p><p className="font-mono text-[10px] uppercase tracking-[.14em] text-[#e0ad85]">Brain Code intelligence</p></div></div>
        <a href="/#brain-code" onClick={()=>{clearBrainCodeHandoff();setReport(null)}} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold hover:bg-white/10"><ArrowLeft size={16}/>New lookup</a>
      </div>
    </header>
    <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-8 sm:py-8">
      {report?<BrainCodeDossier key={report.signature.key+report.signature.updatedAt} report={report}/>:<section className="mx-auto mt-16 max-w-xl rounded-2xl border border-white/15 bg-[#14202c] p-8"><h1 className="font-display text-3xl">Open a Brain Code report</h1><p className="mt-3 text-sm leading-relaxed text-white/80">For your privacy, this report page does not retain the previous code or report after a refresh. Enter a valid Brain Code to load the current approved information.</p><a href="/#brain-code" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#e0ad85] px-4 py-2 text-sm font-bold text-[#0b111a]"><Search size={16}/>Enter Brain Code</a></section>}
    </div>
  </main>
}
