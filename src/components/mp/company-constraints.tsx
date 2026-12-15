import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { CompanyWorkspace } from "@/lib/mindprint/types";

type Status="hypothesis"|"verified";
type Constraint={id:string;title:string;location:string;observation:string;source:string;status:Status;owner:string;metric:string;baseline:string;target:string;createdAt:string;updatedAt:string};
type RecordData={version:1;constraints:Constraint[]};
const key=(id:string)=>"mindprint:constraints:"+id;
function read(id:string):RecordData{
  try {const x=JSON.parse(localStorage.getItem(key(id))||"null");if(x?.version===1&&Array.isArray(x.constraints))return x;}catch{}
  return {version:1,constraints:[]};
}
const steps=[
  ["Identify","Verify which part of the workflow limits company-wide throughput."],
  ["Exploit","Protect existing constraint capacity and remove avoidable interruptions."],
  ["Subordinate","Align upstream work releases and downstream priorities to the constraint."],
  ["Elevate","Test additional capacity or structural changes only when needed."],
  ["Repeat","Measure the result and check whether the constraint moved."]
] as const;
export function CompanyConstraints({workspace}:{workspace:CompanyWorkspace}){
  const [data,setData]=useState<RecordData>(()=>read(workspace.id));
  const [title,setTitle]=useState(""),[location,setLocation]=useState(""),[observation,setObservation]=useState("");
  const [source,setSource]=useState(""),[owner,setOwner]=useState(""),[metric,setMetric]=useState("");
  const [baseline,setBaseline]=useState(""),[target,setTarget]=useState("");
  const [selected,setSelected]=useState<string|null>(null);
  const current=useMemo(()=>data.constraints.find(x=>x.id===selected)||data.constraints[0],[data,selected]);
  function save(next:RecordData){setData(next);try{localStorage.setItem(key(workspace.id),JSON.stringify(next));}catch{}}
  function add(){
    if(!title.trim()||!observation.trim()||!source.trim())return;
    const at=new Date().toISOString();
    const item:Constraint={id:crypto.randomUUID(),title:title.trim(),location:location.trim(),observation:observation.trim(),source:source.trim(),status:"hypothesis",owner:owner.trim(),metric:metric.trim(),baseline:baseline.trim(),target:target.trim(),createdAt:at,updatedAt:at};
    save({...data,constraints:[item,...data.constraints]});setSelected(item.id);setTitle("");setLocation("");setObservation("");setSource("");setOwner("");setMetric("");setBaseline("");setTarget("");
  }
  function update(id:string,patch:Partial<Constraint>){save({...data,constraints:data.constraints.map(c=>c.id===id?{...c,...patch,updatedAt:new Date().toISOString()}:c)});}
  const verified=data.constraints.filter(x=>x.status==="verified").length;
  return <section className="space-y-6">
    <header className="space-y-2"><div className="eyebrow text-amber">AETHERIS / THEORY OF CONSTRAINTS</div><h2 className="text-2xl">Constraint Intelligence</h2><p className="max-w-3xl text-sm text-fg-muted">Investigate system constraints using observed evidence, not personality scores. Every finding begins as a hypothesis. Verification requires operational records and human review. This first release saves investigation records in this browser only.</p></header>
    <div className="grid grid-cols-3 gap-3">{[["Investigations",data.constraints.length],["Verified",verified],["Unverified",data.constraints.length-verified]].map(([label,value])=><div key={label} className="border border-line bg-panel-2 p-4"><div className="eyebrow">{label}</div><div className="mt-2 text-2xl text-amber">{value}</div></div>)}</div>
    <div className="grid gap-6 xl:grid-cols-2">
      <div className="space-y-4 border border-line p-4"><h3 className="text-lg">Record a potential constraint</h3>
        <label className="block text-xs text-fg-muted">Constraint title<input className="mt-1 w-full border border-line bg-panel-2 p-2 text-sm" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Approval queue delaying delivery"/></label>
        <label className="block text-xs text-fg-muted">Workflow or department<input className="mt-1 w-full border border-line bg-panel-2 p-2 text-sm" value={location} onChange={e=>setLocation(e.target.value)} placeholder="Finance → Operations"/></label>
        <label className="block text-xs text-fg-muted">Observed issue<textarea className="mt-1 w-full border border-line bg-panel-2 p-2 text-sm" value={observation} onChange={e=>setObservation(e.target.value)} placeholder="What is delayed, and how do we know?"/></label>
        <label className="block text-xs text-fg-muted">Evidence source / record reference<textarea className="mt-1 w-full border border-line bg-panel-2 p-2 text-sm" value={source} onChange={e=>setSource(e.target.value)} placeholder="Report ID, approval log, interview, timestamp..."/></label>
        <div className="grid grid-cols-2 gap-3">{[["Owner",owner,setOwner],["Validation metric",metric,setMetric],["Baseline",baseline,setBaseline],["Target",target,setTarget]].map(([label,value,change])=><label key={label as string} className="block text-xs text-fg-muted">{label as string}<input className="mt-1 w-full border border-line bg-panel-2 p-2 text-sm" value={value as string} onChange={e=>(change as (x:string)=>void)(e.target.value)}/></label>)}</div>
        <Button onClick={add} disabled={!title.trim()||!observation.trim()||!source.trim()}>Add investigation</Button>
      </div>
      <div className="space-y-4"><h3 className="text-lg">Constraint register</h3>
        {!data.constraints.length&&<p className="border border-line p-4 text-sm text-fg-muted">No operational constraints verified or recorded. Add a source-backed investigation to begin. Mindprint behavior alone is not evidence of a bottleneck.</p>}
        {data.constraints.map(c=><button key={c.id} type="button" onClick={()=>setSelected(c.id)} className={`w-full border p-4 text-left ${current?.id===c.id?"border-amber":"border-line"}`}><div className="flex justify-between gap-3"><strong>{c.title}</strong><span className="text-xs text-amber">{c.status}</span></div><p className="mt-2 text-xs text-fg-muted">{c.location||"Location not specified"} · {c.metric||"Metric not specified"}</p></button>)}
        {current&&<div className="space-y-3 border border-line bg-panel-2 p-4"><h3 className="text-lg">{current.title}</h3><p className="text-sm">{current.observation}</p><p className="break-words text-xs text-fg-muted">Source: {current.source}</p><p className="text-xs text-fg-muted">Owner: {current.owner||"Unassigned"} · Baseline: {current.baseline||"Unknown"} · Target: {current.target||"Unknown"}</p><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={()=>update(current.id,{status:current.status==="hypothesis"?"verified":"hypothesis"})}>{current.status==="verified"?"Return to hypothesis":"Mark verified after evidence review"}</Button><Button size="sm" variant="outline" onClick={()=>{if(confirm("Delete this investigation?")){save({...data,constraints:data.constraints.filter(x=>x.id!==current.id)});setSelected(null);}}}>Delete</Button></div></div>}
      </div>
    </div>
    <div className="space-y-3"><h3 className="text-xl">Five focusing steps</h3><div className="grid gap-3 md:grid-cols-5">{steps.map(([name,desc],i)=><div key={name} className="border border-line bg-panel-2 p-4"><div className="eyebrow text-amber">{i+1} / {name}</div><p className="mt-2 text-sm text-fg-muted">{desc}</p></div>)}</div></div>
    <p className="text-xs text-fg-dim">Financial impact requires actual throughput, inventory, and operating-expense data. No speculative ROI is presented as fact. Records in this release are device-local and not yet synchronized to the company database.</p>
  </section>;
}
