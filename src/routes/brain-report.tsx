import {createFileRoute} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import {ArrowLeft,Brain,ShieldCheck} from "lucide-react";
import {BrainCodeDossier} from "@/components/mp/brain-code-dossier";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {takeBrainReport} from "@/lib/mindprint/brain-report-handoff";

export const Route=createFileRoute("/brain-report")({
  head:()=>({meta:[
    {title:"Brain Code intelligence | MINDPRINT"},
    {name:"description",content:"Read an authorized professional intelligence report."},
    {name:"robots",content:"noindex,nofollow,noarchive,nosnippet"},
    {name:"referrer",content:"no-referrer"},
  ]}),
  component:BrainReportPage,
});
function BrainReportPage(){
  const [report,setReport]=useState<BrainCodeReport|null>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const authorized=takeBrainReport();
    if(authorized)setReport(authorized);
    setReady(true);
    window.scrollTo({top:0,behavior:"instant"});
  },[]);
  useEffect(()=>{
    // Back-forward cache must not resurrect an expired capability report.
    const restore=(event:PageTransitionEvent)=>{if(event.persisted){setReport(null);setReady(true);}};
    window.addEventListener("pageshow",restore);
    return()=>window.removeEventListener("pageshow",restore);
  },[]);
  return <main className="min-h-screen bg-[#080d14] text-white" aria-label="Standalone Mindprint intelligence page">
    <header className="sticky top-0 z-40 border-b border-[#314454] bg-[#0b121c]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8">
        <a href="/#brain-code" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-white/20 px-3 py-2 text-sm hover:border-[#e0ad85]"><ArrowLeft size={17}/>Return to lookup</a>
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#e0ad85]"><Brain size={19}/>Mindprint intelligence</div>
        <span className="hidden items-center gap-1 text-xs text-white/60 sm:inline-flex"><ShieldCheck size={14}/>Authorized report</span>
      </div>
    </header>
    <div className="mx-auto max-w-[1440px] px-4 pb-12 pt-2 sm:px-8">
      {report?<BrainCodeDossier key={report.signature.key+report.signature.updatedAt} report={report}/>:ready?
        <section className="mx-auto mt-16 max-w-lg rounded-xl border border-white/15 bg-[#131e2b] p-6"><h1 className="text-2xl font-semibold">Open a Brain Code report</h1><p className="mt-3 text-sm leading-relaxed text-white/75">For privacy, report data is not saved in your browser after you leave or reload this page. Enter your Brain Code again to open an authorized report.</p><a href="/#brain-code" className="mt-5 inline-flex min-h-11 items-center rounded-md bg-[#e0ad85] px-4 py-2 text-sm font-semibold text-[#080d14]">Enter Brain Code</a></section>:
        <p role="status" className="mt-12 text-center text-sm text-white/70">Opening intelligence report…</p>}
    </div>
  </main>;
}
