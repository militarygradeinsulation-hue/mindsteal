import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Link2, LoaderCircle } from "lucide-react";
import type { PublicPreview } from "@/lib/mindprint/public-report";
import type { QuickMindmap } from "@/lib/mindprint/embed-mindmap";
import { PublicQuickMindmap } from "@/components/mp/public-quick-mindmap";
import { DeepMindprintReport, type DeepMindprintData } from "@/components/mp/public-expanded-report";

type PreviewResult = { intelligence?: DeepMindprintData; preview?: PublicPreview; priceCents?: number; checkoutReady?: boolean; needsMoreEvidence?: boolean; map?: QuickMindmap | null; saved?: boolean; saveMessage?: string; leadCaptured?: boolean; error?: string };
const ENDPOINT = "/api/public/mindprint";

async function jsonResponse<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "This request could not be completed.");
  return payload;
}
function errorMessage(e: unknown) { return e instanceof Error ? e.message : "Something went wrong."; }

export function PublicScanFunnel() {
  const [url,setUrl] = useState("");
  const [inputMode,setInputMode] = useState<"paste"|"url">("url");
  const [permission,setPermission] = useState(false);
  const [profileText,setProfileText] = useState("");
  const [showPaste,setShowPaste] = useState(false);
  const [scanning,setScanning] = useState(false);
  const [preview,setPreview] = useState<PublicPreview | null>(null);
  const [map,setMap] = useState<QuickMindmap | null>(null);
  const [intelligence,setIntelligence] = useState<DeepMindprintData | null>(null);
  const [saveMessage,setSaveMessage] = useState("");
  const [saved,setSaved] = useState(false);
  const [email,setEmail] = useState("");
  const [fullName,setFullName] = useState("");
  const [company,setCompany] = useState("");
  const [phone,setPhone] = useState("");
  const [leadSubmitted,setLeadSubmitted] = useState(false);
  const [error,setError] = useState("");
  const [receipt,setReceipt] = useState<"delivered"|"processing"|"pending"|"delivery_failed"|null>(null);
  const [checking,setChecking] = useState(false);
  const [checkoutSession,setCheckoutSession] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const value = new URLSearchParams(window.location.search).get("checkout_session");
      if (value && /^cs_(test|live)_/.test(value)) setCheckoutSession(value);
    }
  }, []);

  async function checkDelivery() {
    if (!checkoutSession) return;
    setChecking(true);setError("");
    try {
      const r = await jsonResponse<{status:"delivered"|"processing"|"pending"|"delivery_failed"}>(
        await fetch(ENDPOINT + "?action=status&session_id=" + encodeURIComponent(checkoutSession),{cache:"no-store"})
      );
      setReceipt(r.status);
    } catch(e) {setError(errorMessage(e));}
    finally { setChecking(false); }
  }
  useEffect(() => {
    if (!checkoutSession) return;
    void (async () => {
      setChecking(true);
      try {
        const r = await jsonResponse<{status:"delivered"|"processing"|"pending"|"delivery_failed"}>(
          await fetch(ENDPOINT + "?action=status&session_id=" + encodeURIComponent(checkoutSession),{cache:"no-store"})
        );
        setReceipt(r.status);
      } catch(e) { setError(errorMessage(e)); }
      finally { setChecking(false); }
    })();
  },[checkoutSession]);

  async function startScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!permission) {setError("Please confirm this is your profile or you have permission to scan it.");return;}
    if(fullName.trim().length<2) {setError("Enter your full name.");return;}
    if(!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {setError("Enter a valid email address.");return;}
    if(inputMode==="paste" && profileText.trim().length<16) {
      setError("Paste a short LinkedIn contact summary: name, title and company (16+ characters).");return;
    }
    if(inputMode==="url" && !url.trim()) {setError("Enter a LinkedIn profile URL.");return;}
    setError("");setScanning(true);setPreview(null);setMap(null);setIntelligence(null);setSaved(false);setSaveMessage("");
    try {
      const r = await jsonResponse<PreviewResult>(
        await fetch(ENDPOINT+"?action=scan",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            url: inputMode==="url" ? url.trim() : "",
            consent:permission,
            profileText:inputMode==="paste"||showPaste ? profileText.trim()||undefined : undefined,
            fullName: fullName.trim(),
            email: email.trim(),
            company: company.trim() || undefined,
            phone: phone.trim() || undefined,
          }),
        })
      );
      if(!r.preview) throw new Error("No report preview was returned.");
      // CRM lead capture is independent of report delivery. Always show the
      // scan findings to the person who submitted the form, even when saved.
      setLeadSubmitted(Boolean(r.leadCaptured));
      setPreview(r.preview);
      setMap(r.map ?? null);
      // The scan API already returns the expanded evidence-backed report.
      // The homepage had been discarding it instead of showing the findings.
      setIntelligence(r.intelligence ?? null);
      setSaved(Boolean(r.saved));
      setSaveMessage(r.saveMessage ?? "");
      if (r.needsMoreEvidence && inputMode==="url") setShowPaste(true);
    }catch(e){
      const message=errorMessage(e);
      setError(message);
      if(inputMode==="url" && /paste|public material|insufficient|source/i.test(message)) setShowPaste(true);
    }finally{setScanning(false);}
  }
  return <section id="try-mindprint" className="mp-glass-section mp-glass-scan border-b p-5 sm:p-8 md:p-12" aria-labelledby="self-scan-heading">
    <div className={preview || checkoutSession ? "grid gap-10 lg:grid-cols-[1fr_.96fr]" : "mx-auto max-w-2xl"}>
      <div className="flex flex-col">
        <div className="mb-5 flex items-center gap-2 text-[#dce8f7]"><Link2 size={18}/><span className="font-mono text-xs tracking-[.1em] uppercase">01 / Start with proof</span></div>
        <h2 id="self-scan-heading" className="ms-stencil-heading max-w-2xl text-[clamp(32px,4.2vw,52px)] leading-[1.12]">Let me show you what I know.</h2>
        <p className="mt-5 max-w-xl text-sm leading-7 text-fg-muted">Give me your professional details or LinkedIn URL. I’ll use publicly attributable evidence to look for decision and communication patterns, then review what the evidence actually supports. You verify it. If it doesn’t impress you, we stop. Your detailed results are not displayed publicly.</p>
        {leadSubmitted && preview?.unlockEligible ? <div className="mp-glass-card mt-8 space-y-5 p-5">
          <CheckCircle2 size={28} className="text-[#dce8f7]"/>
          <h2 className="text-2xl font-bold">Your proof request is in.</h2>
          <p className="text-sm leading-7 text-white/80">Your information is saved for review, and your source-backed findings are available on this page. Verify the evidence first. If it earns your attention, the next step is three companies you want to land. No pitch. Just proof.</p>
          <button type="button" className="ms-action w-full justify-center px-5" onClick={() => setLeadSubmitted(false)}>
            Update details or scan again <ArrowRight size={16} aria-hidden="true" />
          </button>
          <a href="https://www.linkedin.com/in/thejosephtoney" target="_blank" rel="noreferrer noopener"
            className="ms-action ms-action-primary inline-flex min-h-12 items-center justify-center px-5">
            Review your results with me <ArrowRight size={16}/>
          </a>
        </div> : <form onSubmit={startScan} className="mt-8 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="public-full-name" className="block font-mono text-xs uppercase tracking-wider text-white">Full name *</label>
              <input id="public-full-name" required autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)}
                className="w-full border border-[#6b7e95] bg-black px-4 py-3 text-base text-white outline-none focus:border-[#cbd9e9]" placeholder="Jane Smith"/>
            </div>
            <div className="space-y-2">
              <label htmlFor="public-lead-email" className="block font-mono text-xs uppercase tracking-wider text-white">Email *</label>
              <input id="public-lead-email" required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}
                className="w-full border border-[#6b7e95] bg-black px-4 py-3 text-base text-white outline-none focus:border-[#cbd9e9]" placeholder="jane@company.com"/>
            </div>
            <div className="space-y-2">
              <label htmlFor="public-company" className="block font-mono text-xs uppercase tracking-wider text-white">Company</label>
              <input id="public-company" autoComplete="organization" value={company} onChange={e=>setCompany(e.target.value)}
                className="w-full border border-[#6b7e95] bg-black px-4 py-3 text-base text-white outline-none focus:border-[#cbd9e9]" placeholder="Acme Manufacturing"/>
            </div>
            <div className="space-y-2">
              <label htmlFor="public-phone" className="block font-mono text-xs uppercase tracking-wider text-white">Phone</label>
              <input id="public-phone" type="tel" autoComplete="tel" value={phone} onChange={e=>setPhone(e.target.value)}
                className="w-full border border-[#6b7e95] bg-black px-4 py-3 text-base text-white outline-none focus:border-[#cbd9e9]" placeholder="(555) 555-5555"/>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Mindprint input method">
            <button type="button" aria-pressed={inputMode==="paste"}
              onClick={()=>{setInputMode("paste");setError("");}}
              className={`min-h-11 border px-3 py-2 text-sm font-semibold ${inputMode==="paste"?"border-[#cbd9e9] bg-[#202c3d] text-white":"border-[#6b7e95] text-fg-muted"}`}>
              Quick Paste
            </button>
            <button type="button" aria-pressed={inputMode==="url"}
              onClick={()=>{setInputMode("url");setError("");}}
              className={`min-h-11 border px-3 py-2 text-sm font-semibold ${inputMode==="url"?"border-[#cbd9e9] bg-[#202c3d] text-white":"border-[#6b7e95] text-fg-muted"}`}>
              LinkedIn URL
            </button>
          </div>
          {inputMode==="paste" ? (
            <div className="space-y-2">
              <label htmlFor="public-paste" className="block font-mono text-xs uppercase tracking-wider text-white">Paste LinkedIn contact info</label>
              <textarea id="public-paste" required rows={4} maxLength={10000}
                value={profileText} onChange={e=>setProfileText(e.target.value)}
                placeholder={"Jane Smith\nOperations Director at Acme Manufacturing\nAbout: I lead cross-functional teams..."}
                className="w-full resize-y border border-[#6b7e95] bg-[#101010] p-3 text-base text-white outline-none focus:border-[#cbd9e9]"/>
              <p className="text-xs leading-5 text-fg-muted">Name, title and company are enough for a limited contact preview. Add an About section or professional post for stronger evidence. Pasted details are user-provided, not verified LinkedIn data.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="public-linkedin-url" className="block font-mono text-xs uppercase tracking-wider text-white">LinkedIn profile URL</label>
              <input id="public-linkedin-url" name="linkedin" type="url" inputMode="url" required
                placeholder="https://www.linkedin.com/in/yourname"
                value={url} onChange={e=>setUrl(e.target.value)}
                autoComplete="url" className="w-full min-w-0 border border-[#6b7e95] bg-black px-4 py-3 text-base text-white outline-none focus:border-[#cbd9e9]"/>
              <p className="text-xs leading-5 text-fg-muted">Recommended for public-source research. If LinkedIn blocks a profile, Mindprint checks attributable professional webpages and tells you what evidence is missing. Add your own authorized writing for a stronger analysis.</p>
            </div>
          )}
          <button type="submit" disabled={scanning||!permission}
            className="ms-action ms-action-primary min-h-12 w-full justify-center px-5 disabled:opacity-45">
            {scanning ? <><LoaderCircle className="animate-spin" size={17}/> Analyzing…</> : <>Start my free proof <ArrowRight size={16}/></>}
          </button>
          <label className="flex items-start gap-3 text-xs leading-6 text-fg-muted">
            <input className="mt-1 h-4 w-4 shrink-0 accent-[#dce8f7]" type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)}/>
            <span>I confirm this is my profile or I have permission to analyze it, and I agree to save the source-backed scan in Aetheris Technology’s Mindprint research intake.</span>
          </label>
          {inputMode==="url" && showPaste && <div className="space-y-2 border border-[color:var(--accent-border)] bg-black p-4">
            <label htmlFor="public-additional-text" className="block text-xs font-semibold text-white">Additional authorized professional writing (optional)</label>
            <textarea id="public-additional-text" value={profileText} onChange={e=>setProfileText(e.target.value)}
              rows={4} maxLength={10000} placeholder="Paste an About section or professional post..."
              className="w-full border border-[#6b7e95] bg-[#101010] p-3 text-base text-white outline-none focus:border-[#cbd9e9]"/>
          </div>}
          {inputMode==="url" && !showPaste && <button type="button"
            className="text-left text-xs text-[#c8d9ee] underline underline-offset-4"
            onClick={()=>setShowPaste(true)}>Add professional writing for better evidence</button>}
          {scanning && <p aria-live="polite" className="flex items-center gap-2 text-sm text-[#c8d9ee]"><LoaderCircle size={16} className="animate-spin"/> Saving your request and checking attributable public sources. No fabricated data.</p>}
        </form>}
      </div>

      {(checkoutSession || preview) && <div className="ms-stencil-frame mp-glass-card min-w-0 p-5 sm:p-7">
        {checkoutSession ? <div className="space-y-5" role="status">
          <CheckCircle2 size={29} className="text-[#dce8f7]"/>
          <h3 className="font-display text-2xl">Payment confirmation</h3>
          {checking ? <p className="text-sm text-fg-muted">Verifying your Stripe payment and report delivery…</p> :
            receipt === "delivered" ? <p className="text-sm leading-7 text-fg-muted">Your full report has been emailed to your checkout address. The email contains the report, a private printable link, and your Ask This Report assistant.</p> :
            receipt === "delivery_failed" ? <p className="text-sm leading-7 text-fg-muted">Your payment was received, but email delivery needs another attempt. Check again, or contact support using your Stripe receipt.</p> :
            <p className="text-sm leading-7 text-fg-muted">Your order is still being verified or prepared. No second purchase is needed.</p>}
          <button type="button" className="ms-action px-5" disabled={checking} onClick={()=>void checkDelivery()}>Check delivery status</button>
        </div> : preview ? <div className="space-y-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="ms-stencil-label">{preview.coverage === "report_ready" ? "Free snapshot / completed" : "Free snapshot / limited coverage"}</span>
            <span className="border border-[#73849b] px-2 py-1 font-mono text-[10px] uppercase text-[#d6e3f2]">{preview.unlockEligible ? "Free preview" : "More evidence needed"}</span>
          </div>
          <h3 className="text-2xl font-bold">{preview.name}</h3>
          <p className="text-sm text-fg-muted">{preview.role} · {preview.company}</p>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {[["Sources",String(preview.sourceCount)],["Distinct passages",String(preview.distinctPassages)],["Words reviewed",String(preview.analyzedWords)],["Coverage",preview.unlockEligible ? "Ready" : "Limited"]].map(([l,v])=>
              <div key={l} className="min-w-0 border border-[#4f6179] p-3"><div className="break-words text-lg font-semibold">{v}</div><div className="mt-1 font-mono text-[10px] uppercase text-fg-muted">{l}</div></div>
            )}
          </div>
          {map && <PublicQuickMindmap map={map} />}
          {saveMessage && <div className={"border px-3 py-2 text-xs leading-5 " + (saved ? "border-[#657991] bg-[#151e2c] text-[#dce8f7]" : "border-[#596b83] text-white/65")} role="status">
            {saveMessage}
          </div>}
          <div className="space-y-3">
            <p className="font-mono text-xs uppercase tracking-wider text-[#dce8f7]">{preview.highlights.length > 1 ? "Different source-backed examples" : "Available source-backed example"}</p>
            {preview.highlights.length ? preview.highlights.map((item,i)=>
              <div className="border-l-2 border-[#a5b8ce] bg-[#111111] px-4 py-3" key={i}>
                <p className="font-semibold">{item.label}</p>
                <p className="mt-2 text-xs leading-6 text-white/80">{item.observation}</p>
                <p className="mt-2 border-l border-[#60738d] pl-3 text-xs leading-6 text-fg-muted">Evidence: “{item.evidence}”</p>
                <p className="mt-2 break-words font-mono text-[10px] text-[#c8d9ee]">{item.source}</p>
                {item.sourceUrl && /^https?:\/\//i.test(item.sourceUrl) &&
                  <a href={item.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-2 inline-flex text-[11px] text-[#c8d9ee] underline underline-offset-4">View cited source <ArrowRight size={13}/></a>}
              </div>
            ) : <p className="text-xs leading-6 text-fg-muted">The LinkedIn URL is saved as a reference, but no attributable professional text could be retrieved. Paste your About section or posts to build a useful report.</p>}
          </div>
          {!preview.unlockEligible && <div className="space-y-3 border border-[#657d98] bg-[#131d2b] p-4" role="status">
            <p className="font-semibold text-[#dce8f7]">We found your professional footprint, but need more detail.</p>
            <p className="text-sm leading-6 text-white/80">{preview.nextStep}</p>
            <button type="button" onClick={() => {
              setShowPaste(true);
              document.getElementById("public-linkedin-url")?.scrollIntoView({behavior:"smooth",block:"center"});
            }} className="ms-action px-4 text-white">Add your professional text <ArrowRight size={15}/></button>
            <p className="text-xs text-fg-muted">We search the exact profile and publicly linked professional websites first. We never charge for an evidence-limited report.</p>
          </div>}
          <p className="text-xs leading-5 text-fg-muted">{preview.limitation}</p>
        </div> : null}
        {error && <div className="mt-5 border border-[#ae6476] bg-[#221722] p-3 text-sm leading-6 text-[#f5bdc7]" role="alert">{error}</div>}
      </div>}
    </div>
    {!preview && !checkoutSession && error && <p className="mx-auto mt-4 max-w-2xl text-sm text-[#f5bdc7]" role="alert">{error}</p>}
    {preview && intelligence && !checkoutSession && <div className="mt-8 min-w-0 border-t border-[color:var(--accent-border)] pt-8" aria-label="Full free evidence analysis">
      <DeepMindprintReport data={intelligence} />
    </div>}
  </section>;
}
