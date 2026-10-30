import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { authorizedCompanyScans } from "@/lib/mindprint/collaboration";
import type { CompanyWorkspace, Mindprint } from "@/lib/mindprint/types";
import { inputCls } from "./kit";

export function CompanyCompare({ w, mps }: { w: CompanyWorkspace; mps: Mindprint[] }) {
  const available = authorizedCompanyScans(w,mps);
  const [first,setFirst] = useState(available[0]?.id??"");
  const [second,setSecond] = useState(available[1]?.id??"");
  const valid = first!==second&&available.some(p=>p.id===first)&&available.some(p=>p.id===second);
  return <section className="my-6 space-y-3 border-y border-line py-5 no-print"><h3 className="text-lg">Team collaboration comparison</h3><p className="text-xs text-fg-muted">Authorized linked scans only. Hypothetical working patterns stay separate from confirmed reporting and workflow links. Individual source excerpts remain private.</p><div className="grid gap-3 sm:grid-cols-2">{[[first,setFirst],[second,setSecond]].map(([value, setter],i)=><label key={i} className="min-w-0 text-xs">{i===0?'First':'Second'} team member<select aria-label={`${i===0?'First':'Second'} team member`} className={`${inputCls} mt-2`} value={value as string} onChange={e=>(setter as (v:string)=>void)(e.target.value)}><option value="">Choose authorized member</option>{available.map(p=><option key={p.id} value={p.id}>{p.subject.name}</option>)}</select></label>)}</div>{valid?<Button asChild className="h-auto min-h-9 whitespace-normal"><Link to="/compare" search={{ids:`${first},${second}`,company:w.id}}>Compare selected team members</Link></Button>:<Button disabled className="h-auto min-h-9 whitespace-normal">Compare selected team members</Button>}{available.length<2&&<p className="text-xs text-fg-dim">Authorize at least two distinct linked scans in Team.</p>}</section>;
}