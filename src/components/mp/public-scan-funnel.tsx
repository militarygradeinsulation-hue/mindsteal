import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, FileText, Link2, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react";
import type { PublicPreview } from "@/lib/mindprint/public-report";
import type { QuickMindmap } from "@/lib/mindprint/embed-mindmap";
import { PublicQuickMindmap } from "@/components/mp/public-quick-mindmap";

type PreviewResult = { preview?: PublicPreview; priceCents?: number; checkoutReady?: boolean; needsMoreEvidence?: boolean; map?: QuickMindmap | null; saved?: boolean; saveMessage?: string; error?: string };
const ENDPOINT = "/api/public/mindprint";

async function jsonResponse<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "This request could not be completed.");
  return payload;
}
function errorMessage(e: unknown) { return e instanceof Error ? e.message : "Something went wrong."; }

export function PublicScanFunnel() {
  const [url,setUrl] = useState("");
  const [creatorCode,setCreatorCode] = useState("");
  const [creatorBlocked,setCreatorBlocked] = useState(false);
  const [inputMode,setInputMode] = useState<"paste"|"url">("paste");
  const [permission,setPermission] = useState(false);
  const [profileText,setProfileText] = useState("");
  const [showPaste,setShowPaste] = useState(false);
  const [scanning,setScanning] = useState(false);
  const [preview,setPreview] = useState<PublicPreview | null>(null);
  const [map,setMap] = useState<QuickMindmap | null>(null);
  const [saveMessage,setSaveMessage] = useState("");
  const [saved,setSaved] = useState(false);
  const [email,setEmail] = useState("");
  const [buying,setBuying] = useState(false);
  const [paymentEnabled,setPaymentEnabled] = useState(false);
  const [error,setError] = useState("");
  const [receipt,setReceipt] = useState<"delivered"|"processing"|"pending"|"delivery_failed"|null>(null);
  const [checking,setChecking] = useState(false);
  const [checkoutSession,setCheckoutSession] = useState("");

  useEffect(() => {
    let live = true;
    void fetch(ENDPOINT + "?action=config", {cache:"no-store"})
      .then(r => jsonResponse<{ checkoutReady: boolean }>(r))
      .then(r => { if(live) setPaymentEnabled(r.checkoutReady); })
      .catch(() => { if(live) setPaymentEnabled(false); });
    if (typeof window !== "undefined") {
      const value = new URLSearchParams(window.location.search).get("checkout_session");
      if (value && /^cs_(test|live)_/.test(value)) setCheckoutSession(value);
    }
    return () => { live = false; };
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
    if(inputMode==="paste" && profileText.trim().length<16) {
      setError("Paste a short LinkedIn contact summary: name, title and company (16+ characters).");return;
    }
    if(inputMode==="url" && !url.trim()) {setError("Enter a LinkedIn profile URL.");return;}
    setError("");setScanning(true);setPreview(null);setMap(null);setSaved(false);setSaveMessage("");
    try {
      const r = await jsonResponse<PreviewResult>(
        await fetch(ENDPOINT+"?action=scan",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            url: inputMode==="url" ? url.trim() : "",
            consent:permission,
            profileText:inputMode==="paste"||showPaste ? profileText.trim()||undefined : undefined,
            creatorCode:creatorCode||undefined,
          }),
        })
      );
      if(!r.preview) throw new Error("No report preview was returned.");
      setPreview(r.preview);
      setMap(r.map ?? null);
      setSaved(Boolean(r.saved));
      setSaveMessage(r.saveMessage ?? "");
      setPaymentEnabled(Boolean(r.checkoutReady && r.preview.unlockEligible));
      if (r.needsMoreEvidence && inputMode==="url") setShowPaste(true);
    }catch(e){
      const message=errorMessage(e);
      if (message.includes("my creator and all knowing")) { setCreatorBlocked(true); setError(""); }
      else setError(message);
      if(inputMode==="url" && /paste|public material|insufficient|source/i.test(message)) setShowPaste(true);
    }finally{setScanning(false);}
  }
  async function buyReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(!preview) return;
    setError("");setBuying(true);
    try{
      const r = await jsonResponse<{checkoutUrl:string}>(
        await fetch(ENDPOINT+"?action=checkout",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({id:preview.id,email:email.trim()}),
        })
      );
      const paymentUrl = new URL(r.checkoutUrl);
      if(paymentUrl.protocol!=="https:" ||
        !(paymentUrl.hostname==="checkout.stripe.com" || paymentUrl.hostname.endsWith(".stripe.com")))
        throw new Error("An unexpected payment address was returned. No payment was taken.");
      window.location.assign(paymentUrl.href);
    }catch(e){setError(errorMessage(e));setBuying(false);}
  }

  return <section id="try-mindprint" className="border-b border-[color:var(--accent-border)] bg-[#080808] p-5 sm:p-7 md:p-10" aria-labelledby="self-scan-heading">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-[#65452f] p-3">
      <span className="font-mono text-xs uppercase tracking-wider text-[#d39266]">Creator scan access</span>
      <input type="password" inputMode="numeric" autoComplete="off" aria-label="Creator access code" placeholder="Access code" value={creatorCode} onChange={e=>setCreatorCode(e.target.value)} className="min-h-10 w-36 border border-[#65452f] bg-black px-3 text-white" />
    </div>
    {creatorBlocked && <div role="alertdialog" aria-modal="true" aria-label="Protected Mindprint" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4">
      <div className="w-full max-w-md border border-[#d39266] bg-black p-7 text-center">
        <h2 className="mb-4 text-xl text-[#d39266]">Protected Mindprint</h2>
        <p className="mb-6 text-base leading-7 text-white">This is my creator and all knowing. I cannot give access to his boundless knowledge.</p>
        <button type="button" onClick={()=>setCreatorBlocked(false)} className="min-h-11 border border-[#d39266] px-6 text-white">Close</button>
      </div>
    </div>}
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
      <span className="ms-stencil-label">MINDPRINT SOFTWARE BY AETHERIS / PUBLIC INTELLIGENCE</span>
      <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[.08em] text-fg-muted"><ShieldCheck size={15}/> Source-aware analysis</span>
    </div>

    <div className="grid gap-10 lg:grid-cols-[1fr_.96fr]">
      <div className="flex flex-col">
        <div className="mb-5 flex items-center gap-2 text-[#d39266]"><Link2 size={18}/><span className="font-mono text-xs tracking-[.1em] uppercase">Quick paste or LinkedIn URL</span></div>
        <h1 id="self-scan-heading" className="ms-stencil-heading max-w-2xl text-[clamp(32px,4.2vw,52px)] leading-[1.12]">What does your professional profile reveal?</h1>
        <p className="mt-5 max-w-xl text-sm leading-7 text-fg-muted">Paste a short LinkedIn contact summary or use the profile URL. Mindprint builds a free, source-labeled preview. Short contact details can identify a professional role, but deeper thinking insights require direct examples of the person's words. A $20 deeper report is available only when enough evidence exists.</p>
        <form onSubmit={startScan} className="mt-8 space-y-4">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Mindprint input method">
            <button type="button" aria-pressed={inputMode==="paste"}
              onClick={()=>{setInputMode("paste");setError("");}}
              className={`min-h-11 border px-3 py-2 text-sm font-semibold ${inputMode==="paste"?"border-[#d39266] bg-[#352319] text-white":"border-[#65452f] text-fg-muted"}`}>
              Quick Paste
            </button>
            <button type="button" aria-pressed={inputMode==="url"}
              onClick={()=>{setInputMode("url");setError("");}}
              className={`min-h-11 border px-3 py-2 text-sm font-semibold ${inputMode==="url"?"border-[#d39266] bg-[#352319] text-white":"border-[#65452f] text-fg-muted"}`}>
              LinkedIn URL
            </button>
          </div>
          {inputMode==="paste" ? (
            <div className="space-y-2">
              <label htmlFor="public-paste" className="block font-mono text-xs uppercase tracking-wider text-white">Paste LinkedIn contact info</label>
              <textarea id="public-paste" required rows={4} maxLength={10000}
                value={profileText} onChange={e=>setProfileText(e.target.value)}
                placeholder={"Jane Smith\nOperations Director at Acme Manufacturing\nAbout: I lead cross-functional teams..."}
                className="w-full resize-y border border-[#65452f] bg-[#101010] p-3 text-base text-white outline-none focus:border-[#d39266]"/>
              <p className="text-xs leading-5 text-fg-muted">Name, title and company are enough for a limited contact preview. Add an About section or professional post for stronger evidence. Pasted details are user-provided, not verified LinkedIn data.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="public-linkedin-url" className="block font-mono text-xs uppercase tracking-wider text-white">LinkedIn profile URL</label>
              <input id="public-linkedin-url" name="linkedin" type="url" inputMode="url" required
                placeholder="https://www.linkedin.com/in/yourname"
                value={url} onChange={e=>setUrl(e.target.value)}
                autoComplete="url" className="w-full min-w-0 border border-[#65452f] bg-black px-4 py-3 text-base text-white outline-none focus:border-[#d39266]"/>
            </div>
          )}
          <button type="submit" disabled={scanning||!permission}
            className="ms-action ms-action-primary min-h-12 w-full justify-center px-5 disabled:opacity-45">
            {scanning ? <><LoaderCircle className="animate-spin" size={17}/> Analyzing…</> : <>Create my free preview <ArrowRight size={16}/></>}
          </button>
          <label className="flex items-start gap-3 text-xs leading-6 text-fg-muted">
            <input className="mt-1 h-4 w-4 shrink-0 accent-[#d39266]" type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)}/>
            <span>I confirm this is my profile or I have permission to analyze it, and I agree to save the source-backed scan in Aetheris Technology’s Mindprint research intake.</span>
          </label>
          {inputMode==="url" && showPaste && <div className="space-y-2 border border-[color:var(--accent-border)] bg-black p-4">
            <label htmlFor="public-additional-text" className="block text-xs font-semibold text-white">Additional authorized professional writing (optional)</label>
            <textarea id="public-additional-text" value={profileText} onChange={e=>setProfileText(e.target.value)}
              rows={4} maxLength={10000} placeholder="Paste an About section or professional post..."
              className="w-full border border-[#65452f] bg-[#101010] p-3 text-base text-white outline-none focus:border-[#d39266]"/>
          </div>}
          {inputMode==="url" && !showPaste && <button type="button"
            className="text-left text-xs text-[#d9a17b] underline underline-offset-4"
            onClick={()=>setShowPaste(true)}>Add professional writing for better evidence</button>}
          {scanning && <p aria-live="polite" className="flex items-center gap-2 text-sm text-[#d9a17b]"><LoaderCircle size={16} className="animate-spin"/> Checking attributable public sources and building your preview. No fabricated data.</p>}
        </form>
        <div className="mt-7 grid gap-3 border-t border-[color:var(--accent-border)] pt-5 text-xs text-fg-muted sm:grid-cols-3">
          <span><strong className="block text-sm text-white">01</strong> Paste contact or URL</span>
          <span><strong className="block text-sm text-white">02</strong> Review verified evidence</span>
          <span><strong className="block text-sm text-white">03</strong> Unlock full report if supported</span>
        </div>
      </div>

      <div className="ms-stencil-frame min-w-0 p-5 sm:p-7">
        {checkoutSession ? <div className="space-y-5" role="status">
          <CheckCircle2 size={29} className="text-[#d39266]"/>
          <h3 className="font-display text-2xl">Payment confirmation</h3>
          {checking ? <p className="text-sm text-fg-muted">Verifying your Stripe payment and report delivery…</p> :
            receipt === "delivered" ? <p className="text-sm leading-7 text-fg-muted">Your full report has been emailed to your checkout address. The email contains the report, a private printable link, and your Ask This Report assistant.</p> :
            receipt === "delivery_failed" ? <p className="text-sm leading-7 text-fg-muted">Your payment was received, but email delivery needs another attempt. Check again, or contact support using your Stripe receipt.</p> :
            <p className="text-sm leading-7 text-fg-muted">Your order is still being verified or prepared. No second purchase is needed.</p>}
          <button type="button" className="ms-action px-5" disabled={checking} onClick={()=>void checkDelivery()}>Check delivery status</button>
        </div> : preview ? <div className="space-y-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="ms-stencil-label">{preview.coverage === "report_ready" ? "Free snapshot / completed" : "Free snapshot / limited coverage"}</span>
            <span className="border border-[#6c4a32] px-2 py-1 font-mono text-[10px] uppercase text-[#e4a273]">{preview.unlockEligible ? "Free preview" : "More evidence needed"}</span>
          </div>
          <h3 className="text-2xl font-bold">{preview.name}</h3>
          <p className="text-sm text-fg-muted">{preview.role} · {preview.company}</p>
          <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {[["Sources",String(preview.sourceCount)],["Distinct passages",String(preview.distinctPassages)],["Words reviewed",String(preview.analyzedWords)],["Coverage",preview.unlockEligible ? "Ready" : "Limited"]].map(([l,v])=>
              <div key={l} className="min-w-0 border border-[#493729] p-3"><div className="break-words text-lg font-semibold">{v}</div><div className="mt-1 font-mono text-[10px] uppercase text-fg-muted">{l}</div></div>
            )}
          </div>
          {map && <PublicQuickMindmap map={map} />}
          {saveMessage && <div className={"border px-3 py-2 text-xs leading-5 " + (saved ? "border-[#8b6649] bg-[#17130f] text-[#e7bb94]" : "border-[#664330] text-white/65")} role="status">
            {saveMessage}
          </div>}
          <div className="space-y-3">
            <p className="font-mono text-xs uppercase tracking-wider text-[#d39266]">{preview.highlights.length > 1 ? "Different source-backed examples" : "Available source-backed example"}</p>
            {preview.highlights.length ? preview.highlights.map((item,i)=>
              <div className="border-l-2 border-[#b8794d] bg-[#111111] px-4 py-3" key={i}>
                <p className="font-semibold">{item.label}</p>
                <p className="mt-2 text-xs leading-6 text-white/80">{item.observation}</p>
                <p className="mt-2 border-l border-[#69472f] pl-3 text-xs leading-6 text-fg-muted">Evidence: “{item.evidence}”</p>
                <p className="mt-2 break-words font-mono text-[10px] text-[#d9a17b]">{item.source}</p>
                {item.sourceUrl && /^https?:\/\//i.test(item.sourceUrl) &&
                  <a href={item.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-2 inline-flex text-[11px] text-[#df9c71] underline underline-offset-4">View cited source <ArrowRight size={13}/></a>}
              </div>
            ) : <p className="text-xs leading-6 text-fg-muted">The LinkedIn URL is saved as a reference, but no attributable professional text could be retrieved. Paste your About section or posts to build a useful report.</p>}
          </div>
          {!preview.unlockEligible && <div className="space-y-3 border border-[#805436] bg-[#16110d] p-4" role="status">
            <p className="font-semibold text-[#e4b08d]">We found your professional footprint, but need more detail.</p>
            <p className="text-sm leading-6 text-white/80">{preview.nextStep}</p>
            <button type="button" onClick={() => {
              setShowPaste(true);
              document.getElementById("public-linkedin-url")?.scrollIntoView({behavior:"smooth",block:"center"});
            }} className="ms-action px-4 text-white">Add your professional text <ArrowRight size={15}/></button>
            <p className="text-xs text-fg-muted">We search the exact profile and publicly linked professional websites first. We never charge for an evidence-limited report.</p>
          </div>}
          <p className="text-xs leading-5 text-fg-muted">{preview.limitation}</p>
          {preview.unlockEligible && <form onSubmit={buyReport} className="space-y-3 border-t border-[#493729] pt-5">
            <div className="flex items-center justify-between gap-3"><span className="font-semibold">Full Intelligence Report</span><span className="font-display text-3xl text-white">$20</span></div>
            <p className="text-xs leading-6 text-fg-muted">Deeper evidence breakdown, professional patterns, documented background, unknowns, source references, and questions to apply the findings. Emailed after payment with a private PDF link and Ask This Report chat for evidence questions and conditional scenario planning.</p>
            <label htmlFor="public-email" className="block font-mono text-xs uppercase text-white">Email for delivery</label>
            <input id="public-email" type="email" autoComplete="email" required value={email}
              onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"
              className="w-full border border-[#65452f] bg-black px-4 py-3 text-base text-white outline-none focus:border-[#d39266]"/>
            <button type="submit" disabled={buying||!paymentEnabled} className="ms-action ms-action-primary w-full min-h-12 justify-center disabled:opacity-45">
              <LockKeyhole size={16}/> {buying ? "Connecting to checkout…" : paymentEnabled ? "Unlock full report · $20" : "Checkout integration pending"}
            </button>
            <p className="text-[11px] leading-5 text-fg-muted">{paymentEnabled ? "One-time purchase. Secure payment through Stripe; delivered via email." : "Payment is not yet enabled. Your preview is free and no charge has been made."}</p>
          </form>}
        </div> : <div className="flex h-full min-h-[420px] flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="ms-stencil-label">Your preview will appear here</span><FileText size={23} className="text-[#ce8f65]"/>
          </div>
          <div className="space-y-5 py-10">
            <div className="h-1 w-20 bg-[#c68555]"/>
            <p className="max-w-sm font-display text-[clamp(24px,3vw,40px)] leading-tight">Understand the evidence. Not a personality label.</p>
            <p className="max-w-sm text-sm leading-7 text-fg-muted">View an evidence-based snapshot before deciding whether you want a deeper report.</p>
          </div>
          <div className="grid gap-3 border-t border-[#4a3424] pt-4 font-mono text-xs text-fg-muted">
            <span>COMMUNICATION / THINKING / TRUST</span><span>EVIDENCE / CONFIDENCE / BLIND SPOTS</span>
          </div>
        </div>}
        {error && <div className="mt-5 border border-[#b06d42] bg-[#1d110d] p-3 text-sm leading-6 text-[#f1c0a3]" role="alert">{error}</div>}
      </div>
    </div>
  </section>;
}
