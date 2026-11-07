import { useEffect, useMemo, useState } from "react";
import { resolveDetectiveCompanyUrl } from "@/lib/mindprint/detective-company-url";
import { Search, Mail, Linkedin, Phone, Clock, Copy, Check, Loader2, Users, Radar, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Mindprint, CompanyWorkspace } from "@/lib/mindprint/types";
import type { Model } from "@/lib/mindprint/model";
import { inputCls } from "./kit";
import { toast } from "sonner";

type Plan = {
  best_angle?: { title?: string; why_this_one?: string; evidence?: string[] };
  deduction_chain?: { from?: string; to?: string; evidence?: string }[];
  recent_trigger?: { signal?: string; why_now?: string; url?: string | null } | null;
  method?: { kind?: string; label?: string; reason?: string };
  time?: { day?: string; window?: string; reason?: string };
  messages?: { email?: string; linkedin_soft?: string; linkedin_forensic?: string; call_opener?: string };
  why_now?: string;
};
type Contact = {
  name?: string; title?: string; employer?: string; location?: string; linkedin_url?: string;
  best_email?: string | null;
  emails?: { email?: string; type?: string; grade?: string | null; smtp_valid?: unknown; source?: string }[];
  phones?: { number?: string; type?: string; source?: string }[];
  additional_contacts?: { name?: string; title?: string; employer?: string; linkedin_url?: string; best_email?: string | null; phones?: { number?: string; type?: string }[] }[];
  source?: string;
};
type Result = {
  ok?: boolean; contact?: Contact | null; recent_signals?: { url?: string; title?: string; description?: string }[];
  plan?: Plan; providers?: { rocketreach?: boolean; firecrawl?: boolean; ai?: boolean };
  company_site?: { leadership?: unknown[]; social_links?: Record<string,unknown>; summary?: string; company?: Record<string,unknown> } | null;
  error?: string;
};

const field = `${inputCls} w-full min-w-0`;
const label = (v?: string | null) => v?.trim() || "Not found";
function CopyButton({text}:{text:string}) {
  const [done,setDone]=useState(false);
  return <Button size="sm" variant="outline" disabled={!text} onClick={async()=>{await navigator.clipboard.writeText(text);setDone(true);setTimeout(()=>setDone(false),1200);}}>
    {done?<Check/>:<Copy/>}{done?"Copied":"Copy"}
  </Button>;
}
function compactMindprint(model: Model) {
  return {
    synthesis:model.synthesis.slice(0,6),
    thinking:model.thinking.slice(0,5).map(x=>({label:x.label,strength:x.strength})),
    trust:model.trust.slice(0,5).map(x=>({label:x.label,strength:x.strength})),
    proof:model.proof.slice(0,5).map(x=>({label:x.label,strength:x.strength})),
    decisionFlow:model.decisionFlow.slice(0,8).map(x=>x.step),
    friction:model.friction.slice(0,5).map(x=>({label:x.label,why:x.why,alternative:x.alternative})),
    evidenceCount:model.evidenceCount,
  };
}
function latestGolden(workspace?: CompanyWorkspace) {
  return (workspace?.goldenReports ?? []).filter(r=>!r.deletedAt).sort((a,b)=>b.uploadedAt.localeCompare(a.uploadedAt))[0];
}

export function DetectiveEngagePanel({mp,model,workspace}:{mp:Mindprint;model:Model;workspace?:CompanyWorkspace}) {
  const suggestedWebsite = useMemo(() => resolveDetectiveCompanyUrl(workspace), [workspace]);
  const [website,setWebsite]=useState(suggestedWebsite);
  const [websiteEdited,setWebsiteEdited]=useState(false);
  useEffect(() => { setWebsite(suggestedWebsite); setWebsiteEdited(false); }, [mp.id]);
  useEffect(() => { if (!websiteEdited) setWebsite(suggestedWebsite); }, [suggestedWebsite, websiteEdited]);
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState("");
  const golden=useMemo(()=>latestGolden(workspace),[workspace]);

  async function run() {
    setBusy(true);setError("");
    try {
      const response=await fetch("/api/detective-engage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
        name:mp.subject.name,role:mp.subject.role,company:mp.subject.company,linkedinUrl:mp.subject.linkedinUrl||"",
        website,industry:workspace?.industry||"",mindprint:compactMindprint(model),goldenReport:golden||null,
      })});
      const data=await response.json() as Result;
      if(!response.ok||data.error) throw new Error(data.error||"Detective scan failed.");
      setResult(data);toast.success("Detective scan complete.");
    } catch(e){setError(e instanceof Error?e.message:"Detective scan failed.");}
    finally{setBusy(false);}
  }

  const contact=result?.contact;
  const plan=result?.plan;
  const messages=plan?.messages??{};
  return <div className="space-y-6">
    <section className="border border-amber/30 bg-amber/5 p-4">
      <div className="flex items-start gap-3"><Radar className="mt-0.5 h-5 w-5 text-amber"/><div>
        <div className="eyebrow text-amber">Detective / Engage</div>
        <h2 className="mt-1 text-xl">Find the person. Know the approach. Pick the moment.</h2>
        <p className="mt-2 max-w-3xl text-sm text-fg-muted">Combines contact enrichment, public company signals, this Mindprint and the linked Company Golden Report. Contact data stays evidence-based; missing details remain missing.</p>
      </div></div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input className={field} aria-label="Company website for detective scan" placeholder="https://company.com" value={website} onChange={e=>{setWebsite(e.target.value);setWebsiteEdited(true);}} disabled={busy}/>
        <Button onClick={()=>void run()} disabled={busy}>{busy?<Loader2 className="animate-spin"/>:<Search/>}{busy?"Investigating…":"Run Detective Scan"}</Button>
      </div>
      <p className="mt-2 text-xs text-fg-muted">{suggestedWebsite ? "Company website preloaded from the linked company workspace or Golden Report. You can change it before scanning." : "Add the company website once to the company workspace or link a Golden Report with a source domain to prefill future scans."}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-fg-dim">
        <span>Mindprint evidence: {model.evidenceCount}</span><span>·</span>
        <span>Golden Report: {golden?"linked":"not linked"}</span><span>·</span>
        <span>Company workspace: {workspace?"linked":"not linked"}</span>
      </div>
      {error&&<p className="mt-3 text-sm text-danger">{error}</p>}
    </section>

    {result&&<>
      <section className="grid gap-3 lg:grid-cols-3">
        <article className="border border-line bg-panel-2 p-4"><Mail className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">Best email</div><p className="mt-2 break-all text-sm">{label(contact?.best_email)}</p><p className="mt-2 text-xs text-fg-dim">{contact?.source==="firecrawl_only"?"Found on public company pages; verify before high-stakes use.":contact?.best_email?"Ranked from available contact evidence.":"No direct email verified."}</p></article>
        <article className="border border-line bg-panel-2 p-4"><Phone className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">Phone</div><p className="mt-2 text-sm">{label(contact?.phones?.[0]?.number)}</p><p className="mt-2 text-xs text-fg-dim">{contact?.phones?.[0]?.type||"No phone verified."}</p></article>
        <article className="border border-line bg-panel-2 p-4"><Linkedin className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">LinkedIn</div><p className="mt-2 break-all text-sm">{label(contact?.linkedin_url||mp.subject.linkedinUrl)}</p><p className="mt-2 text-xs text-fg-dim">{contact?.title?contact.title+" · "+(contact.employer||mp.subject.company):mp.subject.role}</p></article>
      </section>

      <section className="grid gap-3 lg:grid-cols-3">
        <article className="border border-line p-4"><Sparkles className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">Best angle</div><h3 className="mt-2 text-lg">{plan?.best_angle?.title||"Evidence-first outreach"}</h3><p className="mt-2 text-sm text-fg-muted">{plan?.best_angle?.why_this_one||"Lead with the strongest supported signal."}</p></article>
        <article className="border border-line p-4"><Clock className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">Best time</div><h3 className="mt-2 text-lg">{plan?.time?.day||"Tue-Thu"}</h3><p className="text-sm">{plan?.time?.window||"10:00-11:30 AM local"}</p><p className="mt-2 text-xs text-fg-muted">{plan?.time?.reason}</p></article>
        <article className="border border-line p-4">{plan?.method?.kind==="linkedin"?<Linkedin className="h-4 w-4 text-amber"/>:plan?.method?.kind==="phone"?<Phone className="h-4 w-4 text-amber"/>:<Mail className="h-4 w-4 text-amber"/>}<div className="eyebrow mt-3">Best channel</div><h3 className="mt-2 text-lg capitalize">{plan?.method?.kind||"research"}</h3><p className="break-all text-sm">{plan?.method?.label}</p><p className="mt-2 text-xs text-fg-muted">{plan?.method?.reason}</p></article>
      </section>

      {plan?.why_now&&<section className="border-l-2 border-amber pl-4"><div className="eyebrow text-amber">Why now</div><p className="mt-2 text-sm">{plan.why_now}</p></section>}

      {!!result.recent_signals?.length&&<section><div className="eyebrow mb-3">Recent public triggers</div><div className="space-y-2">{result.recent_signals.slice(0,5).map((s,i)=><article key={i} className="border-b border-line py-3"><p className="text-sm">{s.title||s.description}</p>{s.description&&<p className="mt-1 text-xs text-fg-muted">{s.description}</p>}{s.url&&<a className="mt-1 block break-all text-xs text-amber underline" href={s.url} target="_blank" rel="noreferrer">{s.url}</a>}</article>)}</div></section>}

      {!!contact?.additional_contacts?.length&&<section><div className="mb-3 flex items-center gap-2"><Users className="h-4 w-4 text-amber"/><div className="eyebrow">Other decision-makers at {mp.subject.company}</div></div><div className="grid gap-3 md:grid-cols-3">{contact.additional_contacts.map((p,i)=><article key={i} className="border border-line bg-panel-2 p-4"><h3>{p.name||"Unknown"}</h3><p className="mt-1 text-xs text-fg-muted">{p.title||"Title not found"}</p>{p.best_email&&<p className="mt-2 break-all text-xs">{p.best_email}</p>}{p.linkedin_url&&<a className="mt-2 block text-xs text-amber underline" href={p.linkedin_url} target="_blank" rel="noreferrer">LinkedIn</a>}</article>)}</div></section>}

      <section className="space-y-4"><div className="eyebrow">Ready to engage</div>
        {[
          ["Soft LinkedIn first touch",messages.linkedin_soft],
          ["Forensic LinkedIn",messages.linkedin_forensic],
          ["Email",messages.email],
          ["Call opener",messages.call_opener],
        ].map(([title,text])=><article key={title} className="border border-line bg-panel-2 p-4"><div className="flex items-center justify-between gap-3"><h3>{title}</h3><CopyButton text={text||""}/></div><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-fg-muted">{text||"Not generated."}</p></article>)}
      </section>

      {!!plan?.deduction_chain?.length&&<details className="border border-line p-4"><summary className="cursor-pointer text-sm text-amber">Show detective reasoning</summary><div className="mt-4 space-y-3">{plan.deduction_chain.map((d,i)=><div key={i} className="border-l-2 border-line pl-3 text-sm"><p>{d.from} → {d.to}</p><p className="mt-1 text-xs text-fg-dim">{d.evidence}</p></div>)}</div></details>}
    </>}
  </div>;
}
