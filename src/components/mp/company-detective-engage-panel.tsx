import { useMemo, useState } from "react";
import { Search, Users, Mail, Phone, Linkedin, Clock, Loader2, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CompanyWorkspace } from "@/lib/mindprint/types";
import { inputCls } from "./kit";
import { toast } from "sonner";

type Person = { name?: string; title?: string; employer?: string; linkedin_url?: string; best_email?: string | null; phones?: { number?: string; type?: string }[] };
type Result = {
  contact?: Person & { additional_contacts?: Person[]; source?: string };
  company_site?: { leadership?: unknown[]; social_links?: Record<string,unknown>; summary?: string; company?: Record<string,unknown> } | null;
  recent_signals?: { url?: string; title?: string; description?: string }[];
  plan?: { best_angle?: { title?: string; why_this_one?: string }; method?: { kind?: string; label?: string; reason?: string }; time?: { day?: string; window?: string; reason?: string }; why_now?: string };
  error?: string;
};
const field=`${inputCls} w-full min-w-0`;
const latestGolden=(w:CompanyWorkspace)=>(w.goldenReports??[]).filter(r=>!r.deletedAt).sort((a,b)=>b.uploadedAt.localeCompare(a.uploadedAt))[0];

export function CompanyDetectiveEngagePanel({workspace}:{workspace:CompanyWorkspace}) {
  const [website,setWebsite]=useState(workspace.website??"");
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState("");
  const golden=useMemo(()=>latestGolden(workspace),[workspace]);

  async function run(){
    setBusy(true);setError("");
    try{
      const r=await fetch("/api/detective-engage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
        company:workspace.name,website,industry:workspace.industry??"",goldenReport:golden??null,
      })});
      const data=await r.json() as Result;
      if(!r.ok||data.error) throw new Error(data.error||"Company detective scan failed.");
      setResult(data);toast.success("Company contact intelligence complete.");
    }catch(e){setError(e instanceof Error?e.message:"Company detective scan failed.");}
    finally{setBusy(false);}
  }

  const primary=result?.contact;
  const people=[...(primary?.name?[primary]:[]),...(primary?.additional_contacts??[])];
  return <div className="space-y-6">
    <section className="border border-amber/30 bg-amber/5 p-4">
      <div className="flex items-start gap-3"><Radar className="mt-0.5 h-5 w-5 text-amber"/><div>
        <div className="eyebrow text-amber">Company Detective</div>
        <h2 className="mt-1 text-xl">Find the people worth engaging</h2>
        <p className="mt-2 text-sm text-fg-muted">Uses company website evidence, public contact data, leadership signals and the latest Golden Report to identify likely decision-makers and the strongest engagement path.</p>
      </div></div>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input className={field} value={website} onChange={e=>setWebsite(e.target.value)} placeholder="https://company.com" aria-label="Company website"/>
        <Button onClick={()=>void run()} disabled={busy||!website.trim()}>{busy?<Loader2 className="animate-spin"/>:<Search/>}{busy?"Investigating…":"Find Contacts & Timing"}</Button>
      </div>
      <p className="mt-2 text-xs text-fg-dim">Golden Report: {golden?"linked":"not linked"} · Industry: {workspace.industry||"not recorded"}</p>
      {error&&<p className="mt-3 text-sm text-danger">{error}</p>}
    </section>

    {result&&<>
      <section className="grid gap-3 lg:grid-cols-3">
        <article className="border border-line p-4"><Clock className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">Best time</div><h3 className="mt-2">{result.plan?.time?.day||"Tue-Thu"}</h3><p className="text-sm">{result.plan?.time?.window||"10:00-11:30 AM local"}</p><p className="mt-2 text-xs text-fg-muted">{result.plan?.time?.reason}</p></article>
        <article className="border border-line p-4"><Mail className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">Best channel</div><h3 className="mt-2 capitalize">{result.plan?.method?.kind||"research"}</h3><p className="break-all text-sm">{result.plan?.method?.label}</p><p className="mt-2 text-xs text-fg-muted">{result.plan?.method?.reason}</p></article>
        <article className="border border-line p-4"><Radar className="h-4 w-4 text-amber"/><div className="eyebrow mt-3">Best angle</div><h3 className="mt-2">{result.plan?.best_angle?.title||"Evidence-first outreach"}</h3><p className="mt-2 text-xs text-fg-muted">{result.plan?.best_angle?.why_this_one}</p></article>
      </section>

      {result.plan?.why_now&&<section className="border-l-2 border-amber pl-4"><div className="eyebrow text-amber">Why now</div><p className="mt-2 text-sm">{result.plan.why_now}</p></section>}

      <section>
        <div className="mb-3 flex items-center gap-2"><Users className="h-4 w-4 text-amber"/><div className="eyebrow">Likely decision-makers</div></div>
        {!people.length&&<p className="text-sm text-fg-muted">No named decision-maker surfaced. Use the company leadership records below or add a person Mindprint.</p>}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{people.map((p,i)=><article key={i} className="border border-line bg-panel-2 p-4">
          <h3>{p.name||"Unknown"}</h3><p className="mt-1 text-xs text-fg-muted">{p.title||"Title not found"}</p>
          {p.best_email&&<p className="mt-3 flex items-start gap-2 break-all text-xs"><Mail className="mt-0.5 h-3 w-3 shrink-0 text-amber"/>{p.best_email}</p>}
          {p.phones?.[0]?.number&&<p className="mt-2 flex items-center gap-2 text-xs"><Phone className="h-3 w-3 text-amber"/>{p.phones[0].number}</p>}
          {p.linkedin_url&&<a className="mt-2 flex items-center gap-2 break-all text-xs text-amber underline" href={p.linkedin_url} target="_blank" rel="noreferrer"><Linkedin className="h-3 w-3 shrink-0"/>LinkedIn</a>}
        </article>)}</div>
      </section>

      {!!result.recent_signals?.length&&<section><div className="eyebrow mb-3">Recent triggers</div><div className="space-y-2">{result.recent_signals.slice(0,6).map((s,i)=><article key={i} className="border-b border-line py-3"><p className="text-sm">{s.title||s.description}</p>{s.description&&<p className="mt-1 text-xs text-fg-muted">{s.description}</p>}{s.url&&<a href={s.url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-xs text-amber underline">{s.url}</a>}</article>)}</div></section>}
    </>}
  </div>;
}
