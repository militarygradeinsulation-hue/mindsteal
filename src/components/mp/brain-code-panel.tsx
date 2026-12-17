import { useEffect, useMemo, useState } from "react";
import { Brain, Copy, KeyRound, ShieldCheck, ExternalLink } from "lucide-react";
import type { Mindprint, ReportVersion } from "@/lib/mindprint/types";
import { buildBrainSignature, brainProfessionalProfile } from "@/lib/mindprint/brain-code";
import type { ReportShare } from "@/lib/mindprint/report-share-policy";
import { createIntelReportLink, listIntelReportLinks, revokeIntelReportLink } from "@/lib/mindprint/report-share.functions";
import { setState } from "@/lib/mindprint/store";
import { manageWebsiteBrainCode, resolveBrainCode } from "@/lib/mindprint/brain-code.functions";
import { useNavigate } from "@tanstack/react-router";
import { stageBrainReport } from "@/lib/mindprint/brain-report-handoff";

const btn="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-45";

export function BrainCodePanel({mp,report,onCreateReport}:{mp:Mindprint;report?:ReportVersion;onCreateReport:()=>void}){
  const navigate=useNavigate();
  const signature=useMemo(()=>buildBrainSignature(mp),[mp]);
  const sharedSignature=useMemo(()=>buildBrainSignature(brainProfessionalProfile(mp,true)),[mp]);
  const [open,setOpen]=useState(false),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false);
  const [links,setLinks]=useState<ReportShare[]>([]),[message,setMessage]=useState("");
  const [days,setDays]=useState(7);
  const [website,setWebsite]=useState<{published:boolean;code:string|null;needsRepublish?:boolean}|null>(null);
  const [websiteConsent,setWebsiteConsent]=useState(false),[websiteBusy,setWebsiteBusy]=useState(false),[viewBusy,setViewBusy]=useState(false);
  const publishedCode=website?.published&&website.code?website.code:null;
  async function openReport(code:string){
    if(viewBusy||mp.demo)return;
    setViewBusy(true);setMessage("");
    try{
      const result=await resolveBrainCode({data:{code}});
      if(result.status!=="ok")throw new Error("The saved report could not be opened. Check your workspace access and synchronize the profile before trying again.");
      stageBrainReport(result.report);
      await navigate({to:"/brain-report"});
    }catch(error){setMessage(error instanceof Error?error.message:"Unable to open the report.");}
    finally{setViewBusy(false);}
  }
  useEffect(()=>{
    if(mp.demo){setWebsite(null);return;}
    let current=true;
    setWebsite(null);setWebsiteConsent(false);
    void manageWebsiteBrainCode({data:{profileId:mp.id,action:"load"}}).then(value=>{if(current)setWebsite(value);}).catch(()=>{if(current)setWebsite({published:false,code:null});});
    return()=>{current=false;};
  },[mp.id,mp.updatedAt,mp.demo]);
  async function websiteAction(action:"publish"|"revoke"){
    if(websiteBusy||mp.demo)return;
    setWebsiteBusy(true);setMessage("");
    try{
      const value=await manageWebsiteBrainCode({data:{profileId:mp.id,action,consent:websiteConsent}});
      setWebsite(value);setWebsiteConsent(false);
      setMessage(action==="publish"?"Website Brain Code published. Visitors can now view the approved professional report without a workspace login.":"Website lookup access revoked.");
    }catch(error){setMessage(error instanceof Error?error.message:"Could not update website access.");}finally{setWebsiteBusy(false);}
  }
  useEffect(()=>{
    if(!open||!report||mp.demo)return;
    let current=true;
    void listIntelReportLinks({data:{reportId:report.id,purpose:"brain-code"}}).then(result=>{if(current)setLinks(result)}).catch(()=>{if(current)setMessage("Could not load saved codes. Try again after your workspace synchronizes.");});
    return()=>{current=false;};
  },[open,report?.id,mp.demo]);
  const copy=async(code:string)=>{try{await navigator.clipboard.writeText(code);setMessage("Code copied.");}catch{setMessage("Select the code and copy it manually.");}};
  const create=async()=>{
    if(!report||!consent||busy||mp.demo)return;
    setBusy(true);setMessage("");
    try{
      const link=await createIntelReportLink({data:{reportId:report.id,days,purpose:"brain-code",subjectConsent:true}});
      setState(s=>({...s,shares:[...s.shares.filter(x=>x.id!==link.id),link]}));
      setLinks(s=>[link,...s.filter(x=>x.id!==link.id)]);setConsent(false);
      setMessage("Share code created. Anyone you give this code to can read the approved professional report until it expires or you revoke it.");
    }catch(e){setMessage(e instanceof Error?e.message:"Could not create a share code.");}finally{setBusy(false);}
  };
  const revoke=async(id:string)=>{
    if(busy)return;setBusy(true);
    try{
      const result=await revokeIntelReportLink({data:{id}});
      if(!result.ok)throw new Error("Code not found.");
      const at=new Date().toISOString();
      setLinks(s=>s.map(x=>x.id===id?{...x,revokedAt:at,updatedAt:at}:x));
      setState(s=>({...s,shares:s.shares.map(x=>x.id===id?{...x,revokedAt:at,updatedAt:at}:x)}));
      setMessage("Code revoked.");
    }catch(e){setMessage(e instanceof Error?e.message:"Could not revoke the code.");}finally{setBusy(false);}
  };
  return <section className="my-4 rounded-xl border border-[#9b684b]/50 bg-[#131a24]/95 p-4 text-white sm:p-5" aria-label="Human intelligence formula">
    <div className="flex flex-wrap items-center gap-3">
      <Brain size={24} className="shrink-0 text-[#e1ad85]"/>
      <div className="min-w-0 flex-1"><p className="font-mono text-[10px] uppercase tracking-[.14em] text-[#e1ad85]">I Model · Human Intelligence Formula</p>
      <h2 className="text-lg font-semibold">Brain Code</h2></div>
      {publishedCode&&<button className={btn+" border-[#e0ad85] bg-[#e0ad85] !text-[#0b111a]"} type="button" onClick={()=>void copy(publishedCode)}><Copy size={14}/>Copy Brain Code</button>}
      {!mp.demo&&<button className={btn} type="button" disabled={viewBusy} onClick={()=>void openReport(publishedCode??signature.code)}><ExternalLink size={14}/>{viewBusy?"Opening…":"View Brain Code report"}</button>}
      <button className={btn} type="button" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>{open?"Close controls":"Manage access"}</button>
    </div>
    <div className="mt-3 break-all rounded-md border border-[#b98562]/45 bg-[#090f17] px-3 py-3 font-mono text-sm tracking-wide text-[#ffe0c7]">{publishedCode?"Shared formula: ":"Documented formula: "}{publishedCode?publishedCode.split(":")[0]:signature.formula}</div>
    <p className="mt-2 text-xs leading-relaxed text-white/75">{signature.terms.length?signature.terms.length+" supported formula terms · "+signature.passageCount+" distinct supporting passages.":"UN · No supported reasoning formula yet. Add attributable statements to establish it."} The formula evolves with evidence; its lookup key stays stable for this saved profile.</p>
    {signature.terms.length>0&&<div className="mt-3 flex flex-wrap gap-2">{signature.terms.map(t=><span key={t.code} className="rounded-md border border-[#b98562]/40 bg-[#1c222b] px-2 py-1 text-xs"><b className="font-mono text-[#f3bf97]">{t.code}</b> · {t.label}</span>)}</div>}
    <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-white/65"><KeyRound size={14} className="mt-0.5 shrink-0"/>{mp.demo?"Example data cannot be resolved or shared.":publishedCode?"Your Brain Code works directly on the website.":"Your report is ready for private viewing. Enable sharing below to receive a Brain Code that works for visitors without signing in."}</p>
    {!mp.demo&&<div className="mt-4 space-y-3 rounded-lg border border-[#b98562]/50 bg-[#0b111a] p-4">
      <div><h3 className="text-sm font-semibold text-[#f0bb95]">{publishedCode?"Your shareable Brain Code":"Enable your Brain Code"}</h3><p className="mt-1 text-xs leading-relaxed text-white/75">Anyone with this code can view the approved professional report on the main website. Private workspace information is excluded. No sign-in is required to look up a published code.</p></div>
      {website?.published&&website.code?<><input readOnly aria-label="Public website Brain Code" value={website.code} onFocus={e=>e.currentTarget.select()} className="w-full rounded-md border border-[#b98562]/45 bg-[#090f17] px-3 py-3 font-mono text-sm text-[#ffe0c7]"/><div className="flex flex-wrap gap-2"><button className={btn} type="button" onClick={()=>void copy(website.code!)}><Copy size={14}/>Copy Brain Code</button><button className={btn} type="button" disabled={websiteBusy} onClick={()=>void websiteAction("revoke")}>Revoke website access</button></div>
        <p className="text-xs leading-relaxed text-white/75">The earlier private code for this profile ({signature.code}) now opens this public report too.</p>
        {website.needsRepublish&&<div className="space-y-2 rounded-md border border-[#b98562]/40 p-3"><p className="text-xs text-[#f0bb95]">The profile changed since you published. The code still works and shows the approved version. Approve the update to publish the new version.</p><label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" className="mt-1" checked={websiteConsent} onChange={e=>setWebsiteConsent(e.target.checked)}/>I am the person described, or have their explicit permission to publish this update.</label><button type="button" className={btn} disabled={!websiteConsent||websiteBusy} onClick={()=>void websiteAction("publish")}>{websiteBusy?"Publishing…":"Publish update"}</button></div>}</>:<>
        {website?.needsRepublish&&<p className="text-xs text-[#f0bb95]">The saved profile changed. Approve the updated report before publishing it again.</p>}
        <label className="flex items-start gap-2 text-xs leading-relaxed"><input type="checkbox" className="mt-1" checked={websiteConsent} onChange={e=>setWebsiteConsent(e.target.checked)}/>I am the person described, or have their explicit permission to publish this professional report for anyone with its website code.</label>
        <button type="button" className={btn} disabled={!websiteConsent||websiteBusy||website===null} onClick={()=>void websiteAction("publish")}>{websiteBusy?"Enabling…":"Enable Brain Code"}</button>
      </>}
      <a href="/#brain-code" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-xs text-[#e1ad85] underline"><ExternalLink size={13}/>Open website lookup</a>
    </div>}
    {open&&!mp.demo&&<div className="mt-4 space-y-3 border-t border-white/15 pt-4">
      <div className="rounded-md border border-white/15 p-3"><p className="text-xs text-white/75">Earlier private code (opens publicly once Brain Code is enabled)</p><input readOnly aria-label="Personal Brain Code" onFocus={e=>e.currentTarget.select()} value={signature.code} className="mt-2 w-full rounded bg-[#090f17] p-2 font-mono text-xs text-[#ffe0c7]"/><button className={btn+" mt-2"} type="button" onClick={()=>void copy(signature.code)}><Copy size={14}/>Copy private code</button></div>
      <div className="flex items-start gap-2"><ShieldCheck className="mt-0.5 shrink-0 text-[#e1ad85]" size={18}/><div><h3 className="text-sm font-semibold">Share with permission</h3><p className="mt-1 text-xs leading-relaxed text-white/75">The recipient can read source-linked public professional material only. Private notes, conversations, sensitive details, and inferred psychological profiles stay private. Public sharing is off by default. A shared code only includes public source versions approved when you create it; new research requires a new code.</p></div></div>
      {!report?<button className={btn} type="button" onClick={onCreateReport}>Create Intel Report first</button>:<>
        <p className="break-words font-mono text-xs text-[#e1ad85]">Shared formula preview: {sharedSignature.formula}</p>
        <label className="flex items-start gap-2 text-sm leading-relaxed"><input type="checkbox" className="mt-1" checked={consent} onChange={e=>setConsent(e.target.checked)}/>I am the person described, or have their explicit permission to share this professional report.</label>
        <div className="flex flex-wrap items-center gap-2"><label className="text-xs" htmlFor="brain-code-expiry">Expires in</label><select id="brain-code-expiry" className="rounded border border-white/20 bg-[#090f17] p-2 text-xs" value={days} onChange={e=>setDays(Number(e.target.value))}><option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option></select><button className={btn} type="button" disabled={!consent||busy} onClick={()=>void create()}>Create share code</button></div>
        {links.map(link=>{
          const code=sharedSignature.code+"~"+link.token, inactive=!!link.revokedAt||Date.parse(link.expiresAt)<=Date.now();
          return <div key={link.id} className="rounded-md border border-white/15 p-3"><div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/75"><span>{link.revokedAt?"Revoked":inactive?"Expired":"Expires "+link.expiresAt.slice(0,10)}</span>{!inactive&&<div className="flex gap-2"><button className={btn} type="button" onClick={()=>void copy(code)}>Copy share code</button><button className={btn} disabled={busy} type="button" onClick={()=>void revoke(link.id)}>Revoke</button></div>}</div>{!inactive&&<input type="text" readOnly value={code} aria-label="Share Brain Code" onFocus={e=>e.currentTarget.select()} className="mt-2 w-full rounded bg-[#090f17] p-2 font-mono text-xs text-[#ffe0c7]"/>}</div>;
        })}
      </>}
      <a href="/#brain-code" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-xs text-[#e1ad85] underline"><ExternalLink size={13}/>Open Brain Code lookup</a>
    </div>}
    {message&&<p role="status" className="mt-3 text-xs leading-relaxed text-white/80">{message}</p>}
  </section>;
}
