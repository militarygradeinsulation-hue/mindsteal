import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Building2, Link2, Loader2, RefreshCw, UserRoundCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setState, useStore } from "@/lib/mindprint/store";
import { attachGoldenLibraryReport, matchGoldenLibraryIdentity } from "@/lib/mindprint/golden-library-match";
import { toast } from "sonner";

type Item={scanId:string;companyName:string;targetUrl:string;domain:string;completedAt:string;leadName:string;leadEmail:string;creatorName:string;creatorEmail:string;executiveSummary:string;annualLow?:number;annualHigh?:number;report:unknown};
type Identity={scanId:string;companyName:string;domain:string;targetUrl:string;names:string[];emails:string[];completedAt:string;report:unknown};

export const Route=createFileRoute("/_app/golden-library")({
  component:GoldenLibraryPage,
  head:()=>({meta:[{title:"Golden Report Library — MINDPRINT"}]})
});

function money(v?:number){return typeof v==="number"?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(v):"—";}
async function api(body:Record<string,unknown>){
  const r=await fetch("/api/golden-library",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
  const data=await r.json(); if(!r.ok) throw new Error(data.error||"Golden library request failed."); return data;
}

function GoldenLibraryPage(){
  const state=useStore(s=>s);
  const [items,setItems]=useState<Item[]>([]);
  const [loading,setLoading]=useState(false);
  const [connecting,setConnecting]=useState(false);
  const [lastSynced,setLastSynced]=useState<string>("");
  const [error,setError]=useState("");
  const linkedScanIds=useMemo(()=>new Set(state.companyWorkspaces.flatMap(w=>(w.goldenReports??[]).map(r=>r.sourceScanId).filter(Boolean) as string[])),[state.companyWorkspaces]);

  async function load(){
    setLoading(true);setError("");
    try{
      let offset=0; const all:Item[]=[];
      for(let page=0;page<50;page++){
        const d=await api({action:"list",limit:100,offset});
        all.push(...(d.items??[]));
        if(d.nextOffset===null||d.nextOffset===undefined) break;
        offset=d.nextOffset;
      }
      setItems(all);
      setLastSynced(new Date().toISOString());
    }catch(e){setError(e instanceof Error?e.message:"Could not load Golden Report Library.");}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[]);

  async function connectOne(scanId:string){
    const d=await api({action:"match",scanId});
    const identity=d.identity as Identity;
    const matches=matchGoldenLibraryIdentity(identity,state);
    setState(s=>attachGoldenLibraryReport(s,identity));
    return {people:matches.mindprints.length,companies:matches.workspaces.length};
  }
  async function connectAll(){
    setConnecting(true);
    let connected=0,people=0,companies=0,failed=0;
    try{
      for(const item of items){
        if(linkedScanIds.has(item.scanId)) continue;
        try{
          const r=await connectOne(item.scanId); connected++;people+=r.people;companies+=r.companies;
        }catch{failed++;}
      }
      toast.success(`Connected ${connected} Golden Reports · ${people} person matches · ${companies} company matches${failed?` · ${failed} failed`:""}`);
    }finally{setConnecting(false);}
  }

  return <div>
    <div className="mb-6 flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-end md:justify-between">
      <div><div className="eyebrow text-amber">AETHERIS / GOLDEN REPORT INTELLIGENCE</div><h1 className="mt-2 text-3xl">Golden Report Library</h1><p className="mt-2 max-w-3xl text-sm text-fg-muted">All completed Golden Reports available to Mindprint. Connect them to Company Mindprints and existing people using exact identity and company evidence.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={()=>void load()} disabled={loading}><RefreshCw className={loading?"animate-spin":""}/>Refresh</Button><Button onClick={()=>void connectAll()} disabled={connecting||!items.length}>{connecting?<Loader2 className="animate-spin"/>:<Link2/>}{connecting?"Connecting…":"Connect Library"}</Button></div>
    </div>
    {error&&<p role="alert" className="mb-4 text-sm text-danger">Golden Report Library unavailable: {error}. Check the Mindprint Supabase URL, service credentials, and forensic_scans table.</p>}
    <p className="mb-4 text-xs text-fg-muted">Last library refresh: {lastSynced ? new Date(lastSynced).toLocaleString() : "Not yet connected"} · Linking remains manual to avoid associating confidential reports with the wrong people.</p>
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label="Reports" value={items.length}/>
      <Stat label="Connected" value={[...linkedScanIds].length}/>
      <Stat label="Company Mindprints" value={state.companyWorkspaces.filter(w=>!w.deletedAt).length}/>
      <Stat label="People" value={state.mindprints.filter(m=>!m.demo).length}/>
    </div>
    <div className="divide-y divide-line border-y border-line">{items.map(item=>{
      const connected=linkedScanIds.has(item.scanId);
      const id:Identity={scanId:item.scanId,companyName:item.companyName,domain:item.domain,targetUrl:item.targetUrl,names:[item.leadName,item.creatorName].filter(Boolean).map(x=>x.toLowerCase().replace(/[^a-z0-9]+/g," ").trim()),emails:[item.leadEmail,item.creatorEmail].filter(Boolean).map(x=>x.toLowerCase()),completedAt:item.completedAt,report:item.report};
      const matches=matchGoldenLibraryIdentity(id,state);
      return <article key={item.scanId} className="grid gap-4 py-5 lg:grid-cols-[1.2fr_.8fr_auto] lg:items-center">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg">{item.companyName||item.domain||"Unknown company"}</h2>{connected&&<span className="text-xs text-amber">CONNECTED</span>}</div><p className="mt-1 text-xs text-fg-dim">{item.domain||item.targetUrl||"No domain"} · {item.completedAt?.slice(0,10)||"Unknown date"}</p><p className="mt-2 line-clamp-2 text-sm text-fg-muted">{item.executiveSummary||"No executive summary stored."}</p></div>
        <div className="grid grid-cols-2 gap-3 text-sm"><div><div className="eyebrow">Exposure</div><div className="mt-1">{money(item.annualLow)} – {money(item.annualHigh)}</div></div><div><div className="eyebrow">Matches</div><div className="mt-1 flex flex-col gap-1 text-xs">{matches.workspaces.length>0&&<span className="flex items-center gap-1"><Building2 className="h-3 w-3"/>{matches.workspaces.map(w=>w.name).join(", ")}</span>}{matches.mindprints.length>0&&<span className="flex items-center gap-1"><UserRoundCheck className="h-3 w-3"/>{matches.mindprints.map(m=>m.subject.name).join(", ")}</span>}{!matches.workspaces.length&&!matches.mindprints.length&&<span className="text-fg-dim">Will create company workspace</span>}</div></div></div>
        <Button size="sm" variant={connected?"outline":"default"} disabled={connected} onClick={async()=>{try{const r=await connectOne(item.scanId);toast.success(`Connected to ${r.companies} company match(es) and ${r.people} person match(es).`);}catch(e){toast.error(e instanceof Error?e.message:"Could not connect report.");}}}>{connected?"Connected":"Connect"}</Button>
      </article>;
    })}</div>
    {!loading&&!items.length&&!error&&<div className="py-16 text-center text-sm text-fg-muted"><BookOpen className="mx-auto mb-3 h-8 w-8"/>No completed Golden Reports are available in Mindprint yet.</div>}
  </div>;
}
function Stat({label,value}:{label:string;value:number}){return <div className="border border-line bg-panel-2 p-4"><div className="eyebrow">{label}</div><div className="mt-2 text-2xl text-amber">{value}</div></div>}
