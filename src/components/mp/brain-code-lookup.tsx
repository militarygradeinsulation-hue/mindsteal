import {lazy,Suspense,useEffect,useRef,useState} from "react";
import {useNavigate} from "@tanstack/react-router";
import {Brain,Search,ArrowRight,ShieldCheck,KeyRound} from "lucide-react";
import {resolveBrainCode} from "@/lib/mindprint/brain-code.functions";
import {unlockSite} from "@/lib/gate.functions";
import {writeGateToken} from "@/lib/gate-client";
import {parseBrainCode} from "@/lib/mindprint/brain-code";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";
import {stageBrainReport} from "@/lib/mindprint/brain-report-handoff";
import {supabase} from "@/integrations/supabase/client";
import {markSignalCapture,PRIVATE_MIND_CODE_PREFIX} from "@/lib/mindprint/signal-capture";
import {BrainCodeRegistration} from "./brain-code-registration";

const Dossier=lazy(()=>import("./brain-code-dossier").then(m=>({default:m.BrainCodeDossier})));
const action="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#e0ad85] bg-[#e0ad85] px-4 py-2 text-sm font-bold text-[#0b111a] hover:bg-[#f5c6a4] disabled:opacity-50";

export function BrainCodeSearch({onResolved}:{onResolved:(report:BrainCodeReport)=>void}){
  const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[locked,setLocked]=useState(false),[needsAccount,setNeedsAccount]=useState(false);
  const [accessCode,setAccessCode]=useState("");
  const generation=useRef(0);
  useEffect(()=>()=>{generation.current++;},[]);
  const finish=async(request:number,entered:string)=>{
    if(entered.startsWith(PRIVATE_MIND_CODE_PREFIX)){
      markSignalCapture();
      const {data}=await supabase.auth.getSession();
      if(request!==generation.current)return;
      if(!data.session){setNeedsAccount(true);setError("Sign in to your verified Mindprint account, then enter the private code again.");return;}
      const response=await fetch("/api/public/mindprint?action=brain-registration",{method:"POST",
        headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},
        body:JSON.stringify({action:"resolve-private",privateCode:entered})});
      const payload=await response.json();
      if(request!==generation.current)return;
      if(!response.ok){setNeedsAccount(response.status===401);setError(payload.error||"Private Mind Code unavailable.");return;}
      setCode("");setAccessCode("");setLocked(false);setNeedsAccount(false);onResolved(payload.report);return;
    }
    const result=await resolveBrainCode({data:{code:entered}});
    if(request!==generation.current)return;
    if(result.status==="ok"){setCode("");setAccessCode("");setLocked(false);onResolved(result.report);}
    else if(result.status==="locked"){setLocked(true);setError("");}
    else if(result.status==="invalid"){setLocked(false);setError("Enter the complete Brain Code, including all characters after the colon.");}
    else {const legacy=parseBrainCode(entered);setLocked(!!legacy&&!legacy.token);setError("This report is not available in your current workspace or its sharing permission has expired. Check the code or use the workspace that created it.");}
  };
  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();if(!code.trim()||busy)return;
    const request=++generation.current;setBusy(true);setError("");setLocked(false);setNeedsAccount(false);setAccessCode("");
    try{await finish(request,code.trim());}
    catch{if(request===generation.current)setError("Unable to load the report. Try again after checking your connection.");}
    finally{if(request===generation.current)setBusy(false);}
  };
  const unlockAndReveal=async(e:React.FormEvent)=>{
    e.preventDefault();if(busy||!accessCode.trim()||!code.trim())return;
    const request=++generation.current,entered=code.trim();setBusy(true);setError("");
    try{
      const result=await unlockSite({data:{code:accessCode.trim()}});
      if(request!==generation.current)return;
      setAccessCode("");
      if(!result.ok){setError("Incorrect workspace access code. Try again.");return;}
      writeGateToken(result.token);
      await finish(request,entered);
    }catch{if(request===generation.current)setError("Unable to open the workspace report. Check your connection and try again.");}
    finally{if(request===generation.current)setBusy(false);}
  };
  return <div className="rounded-2xl border border-[#b98562]/50 bg-gradient-to-br from-[#172636] via-[#101821] to-[#090d14] p-5 sm:p-8">
      <p className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-widest text-[#e0ad85]"><Brain size={20}/>Human intelligence formula</p>
      <h2 id="brain-code-title" className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Enter your Brain Code.</h2>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/80 sm:text-base">Open a dedicated intelligence report with the interactive brain, documented reasoning, professional background, chronology and supporting sources.</p>
      <form onSubmit={submit} className="mt-5">
        <label htmlFor="brain-code-input" className="block text-sm font-semibold">Brain Code</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row"><input id="brain-code-input" type="text" autoComplete="off" spellCheck={false} autoCapitalize="none" maxLength={440} value={code} onChange={e=>{setCode(e.target.value);setLocked(false);setNeedsAccount(false);setAccessCode("");setError("")}} disabled={busy} placeholder="HIF2[…]… or MIND1.…" required className="min-w-0 flex-1 rounded-lg border border-white/25 bg-[#080e17] px-4 py-3 font-mono text-base text-white placeholder:text-white/45"/><button className={action} type="submit" disabled={busy||!code.trim()}><Search size={17}/>{busy?"Resolving…":"Reveal intelligence"}<ArrowRight size={15}/></button></div>
      </form>
      <p className="mt-3 text-xs leading-relaxed text-white/65"><ShieldCheck size={14} className="mr-1 inline"/>Enter a complete code. Published Brain Codes open for anyone; private Mind Codes require the verified account that generated them.</p>
      {needsAccount&&<a href="/login?next=%2F%3Fsignal_capture%3D1%23brain-code" className={action+" mt-3"}>Sign in to use private Mind Code</a>}
      {locked&&<form onSubmit={unlockAndReveal} className="mt-4 space-y-3 rounded-xl border border-[#b98562]/50 bg-[#0b111a] p-4" aria-label="Open existing Brain Code">
        <h3 className="flex items-center gap-2 text-base font-semibold"><KeyRound size={18} className="text-[#e0ad85]"/>This code is not public yet</h3>
        <p className="text-sm leading-relaxed text-white/80">The owner has not turned on public access for this profile. Ask them to open the profile and select Enable Brain Code. After that, this same code opens for anyone. If you own the workspace, enter your access code below to open it now.</p>
        <label htmlFor="brain-workspace-access" className="block text-sm font-semibold">Workspace access code</label>
        <input id="brain-workspace-access" type="password" autoComplete="off" maxLength={32} value={accessCode} onChange={e=>setAccessCode(e.target.value)} disabled={busy} required className="w-full rounded-lg border border-white/25 bg-[#080e17] px-4 py-3 text-base text-white"/>
        <button type="submit" className={action+" w-full"} disabled={busy||!accessCode.trim()}>{busy?"Opening report…":"Unlock and reveal report"}<ArrowRight size={15}/></button>
        <p className="text-xs text-white/65">Owners: Enable Brain Code on the profile once, and every code you sent for it works publicly.</p>
      </form>}
      {error&&<p role="alert" className="mt-3 rounded-lg border border-[#b98562]/40 bg-[#291f1b] p-3 text-sm text-white/90">{error}</p>}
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
