import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { listPublicLeads, updatePublicLeadStatus, type PublicLeadRow } from "@/lib/mindprint/public-leads.functions";

export const Route = createFileRoute("/_app/leads")({
  head: () => ({ meta: [
    { title: "Public Leads | Mindprint by Aetheris" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
  ] }),
  component: Leads,
});

function Leads() {
  const [leads,setLeads]=useState<PublicLeadRow[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const load=async()=>{setLoading(true);setError("");try{setLeads(await listPublicLeads());}catch(e){setError(e instanceof Error?e.message:"Could not load leads.");}finally{setLoading(false);}};
  useEffect(()=>{void load();},[]);
  const setStatus=async(id:string,status:PublicLeadRow["status"])=>{
    await updatePublicLeadStatus({data:{id,status}});
    setLeads(rows=>rows.map(row=>row.id===id?{...row,status,updated_at:new Date().toISOString()}:row));
  };
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-5">
      <div><p className="font-mono text-xs uppercase tracking-[.16em] text-amber">PUBLIC INTAKE</p><h1 className="mt-2 font-display text-3xl">Mindprint Leads</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-fg-muted">People who submitted the public Mindprint lead form. Review their scan status, source coverage, and contact details before reaching out.</p></div>
      <button type="button" onClick={()=>void load()} className="ms-action px-4 py-2" disabled={loading}><RefreshCw className={"h-4 w-4 "+(loading?"animate-spin":"")}/>Refresh</button>
    </div>
    {error&&<div className="border border-red-500/60 bg-red-950/20 p-4 text-sm text-red-200">{error}</div>}
    {!loading&&!leads.length&&<div className="border border-line p-6 text-sm text-fg-muted">No public leads yet.</div>}
    <div className="grid gap-4">
      {leads.map(lead=><article key={lead.id} className="border border-line bg-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><h2 className="text-xl font-semibold">{lead.full_name}</h2><p className="mt-1 text-sm text-fg-muted">{lead.company||"Company not provided"} · {lead.email}{lead.phone?" · "+lead.phone:""}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-fg-dim">{new Date(lead.created_at).toLocaleString()} · scan {lead.scan_status} · {lead.source_count??0} sources</p></div>
          <select value={lead.status} onChange={e=>void setStatus(lead.id,e.target.value as PublicLeadRow["status"])} className="border border-line bg-black px-3 py-2 text-xs uppercase">
            <option value="new">New</option><option value="reviewing">Reviewing</option><option value="contacted">Contacted</option><option value="closed">Closed</option>
          </select>
        </div>
        {lead.linkedin_url&&<a href={lead.linkedin_url} target="_blank" rel="noreferrer noopener" className="mt-4 inline-flex items-center gap-2 text-sm text-amber underline underline-offset-4">Open LinkedIn <ExternalLink className="h-4 w-4"/></a>}
        {lead.scan_preview&&<div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-4">
          <div><span className="block font-mono text-[10px] uppercase text-fg-dim">Role</span><span className="text-sm">{lead.scan_preview.role||"Not established"}</span></div>
          <div><span className="block font-mono text-[10px] uppercase text-fg-dim">Coverage</span><span className="text-sm">{lead.scan_preview.coverage||lead.scan_status}</span></div>
          <div><span className="block font-mono text-[10px] uppercase text-fg-dim">Sources</span><span className="text-sm">{lead.scan_preview.sourceCount??lead.source_count??0}</span></div>
          <div><span className="block font-mono text-[10px] uppercase text-fg-dim">Words reviewed</span><span className="text-sm">{lead.scan_preview.analyzedWords??0}</span></div>
        </div>}
        {lead.scan_preview?.nextStep&&<p className="mt-4 border-l-2 border-amber pl-3 text-sm leading-6 text-fg-muted">{lead.scan_preview.nextStep}</p>}
      </article>)}
    </div>
  </div>;
}
