import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {ArrowRight,Copy,Linkedin,ShieldCheck} from "lucide-react";
import {supabase} from "@/integrations/supabase/client";
import {isSignalCapture,markSignalCapture,signalHandoff} from "@/lib/mindprint/signal-capture";
import type {BrainCodeReport} from "@/lib/mindprint/brain-code-report";

type Registration={published:boolean;code:string|null;privateCode?:string|null;privateExpiresAt?:string|null;followUpConsent?:boolean;report:BrainCodeReport|null};
const pendingUrl="mindprint.brain-registration.url";
const field="w-full min-w-0 rounded-lg border border-white/20 bg-[#080e17] px-3 py-3 text-sm text-white placeholder:text-white/45";
const primary="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#e0ad85] bg-[#e0ad85] px-4 py-2 text-sm font-bold text-[#0b111a] hover:bg-[#f5c6a4] disabled:opacity-50";
const secondary="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-50";

export function BrainCodeRegistration({renderReport}:{renderReport:(report:BrainCodeReport)=>ReactNode}){
  const [url,setUrl]=useState(""),[fullName,setFullName]=useState(""),[company,setCompany]=useState(""),[role,setRole]=useState(""),[profileText,setProfileText]=useState("");
  const [signal,setSignal]=useState(false),[followUp,setFollowUp]=useState(false);
  const [ready,setReady]=useState(false),[signedIn,setSignedIn]=useState(false),[consent,setConsent]=useState(false),[approval,setApproval]=useState(false);
  const [busy,setBusy]=useState(false),[result,setResult]=useState<Registration|null>(null),[error,setError]=useState(""),[message,setMessage]=useState("");
  const generation=useRef(0);
  useEffect(()=>{
    let active=true;
    const capture=isSignalCapture();
    setSignal(capture);
    if(capture)markSignalCapture();
    try{
      const handed=signalHandoff(window.location.hash);
      setUrl(handed||sessionStorage.getItem(pendingUrl)||"");
      if(handed)sessionStorage.setItem(pendingUrl,handed);
      if(window.location.hash.startsWith("#brain-code-registration&profile=")){
        history.replaceState(history.state,"",window.location.pathname+window.location.search+"#brain-code-registration");
        requestAnimationFrame(()=>document.getElementById("brain-code-registration")?.scrollIntoView({block:"start"}));
      }
    }catch{/* Storage is optional. */}
    void supabase.auth.getSession().then(({data})=>{if(active){setSignedIn(!!data.session);setReady(true);}}).catch(()=>{if(active)setReady(true);});
    const {data}=supabase.auth.onAuthStateChange((_event,session)=>{
      if(!active)return;
      setSignedIn(!!session);setReady(true);
      if(!session){generation.current++;setResult(null);setApproval(false);setBusy(false);}
    });
    return()=>{active=false;generation.current++;data.subscription.unsubscribe();};
  },[]);
  function changeUrl(value:string){
    generation.current++;setUrl(value);setResult(null);setApproval(false);setBusy(false);setMessage("");setError("");
  }
  function signUp(){
    try{sessionStorage.setItem(pendingUrl,url.trim());}catch{/* The visitor can enter the URL again. */}
    window.location.assign("/login?next="+encodeURIComponent(signal?"/?signal_capture=1#brain-code-registration":"/#brain-code-registration"));
  }
  async function operation(action:"preview"|"publish"|"revoke"|"load"|"issue-private"|"revoke-private"|"update-followup"){
    if(busy)return;
    if(!signedIn){if(action==="preview")signUp();return;}
    const request=++generation.current;setBusy(true);setError("");setMessage("");
    try{
      const {data}=await supabase.auth.getSession();
      if(!data.session)throw new Error("Sign in again to manage your Brain Code.");
      const response=await fetch("/api/public/mindprint?action=brain-registration",{
        method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+data.session.access_token},
        body:JSON.stringify({action,url,fullName:fullName||undefined,company:company||undefined,role:role||undefined,profileText:profileText||undefined,consent,publishConsent:approval,signalCapture:signal,followUpConsent:followUp})
      });
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.error||"Registration could not be completed.");
      if(request!==generation.current)return;
      setResult(payload);setApproval(false);if(typeof payload.followUpConsent==="boolean")setFollowUp(payload.followUpConsent);
      try{sessionStorage.setItem(pendingUrl,url.trim());}catch{/* Storage is optional. */}
      if(action==="publish")setMessage("Your website Brain Code is live. Anyone with the code can read this approved report.");
      else if(action==="revoke")setMessage("Website access removed. Your draft remains available to you.");
      else if(action==="revoke-private")setMessage("Your private Mind Code has been revoked. The report remains in your verified account.");
      else if(action==="update-followup")setMessage("Your follow-up preference is saved.");
      else if(payload.privateCode)setMessage("Your private Mind Code is ready. Copy it now; only your verified account can use it.");
      else if(payload.report)setMessage(signal?"Your report is private. Generate a new private Mind Code if needed.":payload.published?"Your published Brain Code is ready to share.":"Review your report, then approve it to receive a website code.");
      else setMessage("No registration for this URL yet. Build your report to get started.");
    }catch(e){if(request===generation.current)setError(e instanceof Error?e.message:"Registration failed.");}
    finally{if(request===generation.current)setBusy(false);}
  }
  function submit(e:FormEvent){e.preventDefault();if(!url.trim()||!consent||busy)return;void operation("preview");}
  async function copy(){
    const code=result?.privateCode||result?.code;
    if(!code)return;
    try{await navigator.clipboard.writeText(code);setMessage(result?.privateCode?"Private Mind Code copied.":"Website Brain Code copied.");}
    catch{setMessage("Select the code and copy it manually.");}
  }
  return <section id="brain-code-registration" aria-labelledby="brain-registration-title" className="mt-4 scroll-mt-24 rounded-2xl border border-[#b98562]/35 bg-[#101923] p-5 sm:p-8">
    <p className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-[#e0ad85]"><Linkedin size={18}/>{signal?"Aetheris Signal Capture · private access":"Register your professional profile"}</p>
    <h3 id="brain-registration-title" className="mt-2 font-display text-2xl font-semibold sm:text-3xl">{signal?"Unlock your private Mind Code.":"Get your own Brain Code."}</h3>
    <p className="mt-2 text-sm leading-relaxed text-white/80">{signal?"Enter your own LinkedIn profile and verify your email through Mindprint. Your source-backed report and expiring Mind Code stay private.":"Start with your LinkedIn profile URL. Mindprint builds a report from attributable professional information. Review the result, then choose whether to publish a code that works on this website."}</p>
    <form onSubmit={submit} className="mt-5 space-y-3">
      <label className="block text-sm font-semibold" htmlFor="brain-register-url">Your LinkedIn profile URL</label>
      <input id="brain-register-url" className={field} value={url} onChange={e=>changeUrl(e.target.value)} placeholder="https://www.linkedin.com/in/your-name" autoComplete="url" spellCheck={false} maxLength={500} required disabled={busy}/>
      {signedIn&&<details className="rounded-lg border border-white/15 p-3">
        <summary className="cursor-pointer text-sm font-semibold text-[#f0bb95]">Add context or your own professional writing (optional)</summary>
        <p className="mt-2 text-xs leading-relaxed text-white/70">If LinkedIn limits public access, paste your own public About section, experience, or professional posts. Do not include private conversations, contact details, or sensitive personal information.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input className={field} aria-label="Full name" placeholder="Full name" value={fullName} onChange={e=>setFullName(e.target.value)} maxLength={120} disabled={busy}/>
          <input className={field} aria-label="Company" placeholder="Company" value={company} onChange={e=>setCompany(e.target.value)} maxLength={160} disabled={busy}/>
          <input className={field+" sm:col-span-2"} aria-label="Professional role" placeholder="Professional role" value={role} onChange={e=>setRole(e.target.value)} maxLength={160} disabled={busy}/>
          <textarea className={field+" min-h-28 sm:col-span-2"} aria-label="Your professional writing" placeholder="Paste your own public professional writing here" value={profileText} onChange={e=>setProfileText(e.target.value)} maxLength={10000} disabled={busy}/>
        </div>
      </details>}
      <label className="flex items-start gap-2 text-sm leading-relaxed text-white/80"><input type="checkbox" className="mt-1" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/>This is my LinkedIn profile. I authorize Mindprint to research my public professional information and use any professional writing I submit.</label>
      {signal&&<div className="rounded-lg border border-white/15 p-3 text-xs leading-relaxed text-white/75">
        <p>Your verified email and request status will be saved by Aetheris for service delivery. No private report data is sent to Aetheris Command.</p>
        <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={followUp} onChange={e=>setFollowUp(e.target.checked)} disabled={busy}/>Optional: Aetheris may contact me about relevant business services. I can withdraw this permission here.</label>
        {signedIn&&<button type="button" className={secondary+" mt-3"} disabled={busy||!url.trim()} onClick={()=>void operation("update-followup")}>Update follow-up preference</button>}
      </div>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primary} disabled={!ready||busy||!consent||!url.trim()}>{busy?"Working…":signedIn?(signal?"Generate my private Mindprint":"Build my Brain Code report"):(signal?"Verify email and continue":"Register with my LinkedIn URL")}<ArrowRight size={15}/></button>
        {signedIn&&<button type="button" className={secondary} disabled={busy||!url.trim()} onClick={()=>void operation("load")}>Find my saved registration</button>}
      </div>
      {!signedIn&&<p className="text-xs leading-relaxed text-white/65">Create or sign in to your account once so you can control and revoke your code. Your LinkedIn URL identifies the professional source; it does not authenticate ownership of that LinkedIn account.</p>}
    </form>
    {result?.report&&<div className="mt-5">{renderReport(result.report)}</div>}
    {signal&&result?.report&&<section className="mt-4 space-y-3 rounded-lg border border-[#b98562]/45 bg-[#0b111a] p-4" aria-label="Private Mind Code">
      <p className="text-sm font-semibold text-[#f0bb95]">Your private Mind Code</p>
      {result.privateCode&&<><input readOnly className={field+" font-mono text-[#ffe0c7]"} aria-label="Private Mind Code" value={result.privateCode} onFocus={e=>e.currentTarget.select()}/>
        <button type="button" className={primary} onClick={()=>void copy()}><Copy size={15}/>Copy private Mind Code</button></>}
      {result.privateExpiresAt&&<p className="text-xs text-white/70">Expires {new Date(result.privateExpiresAt).toLocaleDateString()}. Enter your code in the Brain Code lookup while signed in to this verified account.</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={busy} onClick={()=>void operation("issue-private")}>Generate new private code</button>
        {result.privateExpiresAt&&<button type="button" className={secondary} disabled={busy} onClick={()=>void operation("revoke-private")}>Revoke private code</button>}</div>
      <p className="text-xs text-white/70">Generating a new code invalidates the previous code. The private report is never published by this action.</p>
    </section>}
    {!signal&&result?.report&&!result.published&&<div className="mt-4 space-y-3 rounded-lg border border-[#b98562]/40 bg-[#0b111a] p-4">
      <p className="text-sm font-semibold text-[#f0bb95]">Your report is ready for review.</p>
      <p className="text-sm text-white/75">{result.report.identity.name} · {result.report.sources.length} sources · {result.report.evidence.length} passages · {result.report.signature.terms.length} documented reasoning terms. The draft is not accessible by website code yet.</p>
      <label className="flex items-start gap-2 text-sm leading-relaxed"><input type="checkbox" className="mt-1" checked={approval} onChange={e=>setApproval(e.target.checked)} disabled={busy}/>I have reviewed the report above, and approve sharing this professional information with anyone who has my website Brain Code.</label>
      <button type="button" className={primary} disabled={busy||!approval} onClick={()=>void operation("publish")}>Publish my Brain Code</button>
    </div>}
    {!signal&&result?.published&&result.code&&<div className="mt-4 space-y-3 rounded-lg border border-[#b98562]/45 bg-[#0b111a] p-4">
      <p className="text-sm font-semibold text-[#f0bb95]">Your public website Brain Code</p>
      <input readOnly className={field+" font-mono text-[#ffe0c7]"} aria-label="Your website Brain Code" value={result.code} onFocus={e=>e.currentTarget.select()}/>
      <div className="flex flex-wrap gap-2"><button type="button" className={primary} onClick={()=>void copy()}><Copy size={15}/>Copy website code</button><button type="button" className={secondary} disabled={busy} onClick={()=>void operation("revoke")}>Revoke website access</button></div>
      <p className="text-xs text-white/70">Share this code with anyone. They do not need an account to view the approved report.</p>
    </div>}
    {error&&<p role="alert" className="mt-3 rounded-lg border border-[#b98562]/40 bg-[#291f1b] p-3 text-sm">{error}</p>}
    {message&&<p role="status" className="mt-3 text-sm leading-relaxed text-[#f0bb95]">{message}</p>}
    <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-white/65"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#e0ad85]"/>Private workspace data stays private. Registration verifies email, not control of a LinkedIn account. Mindprint does not measure brain activity or diagnose personality.</p>
  </section>;
}
