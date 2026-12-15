import type { BrainCodeReport } from "./brain-code-report";
import type { VisualNode, VisualEdge } from "../../components/mp/evidence-brain";
import { zone, zonePoint, zonesFor, type ZoneHit } from "./brain-zones";

type RecordDetail = {
  id: string;
  title: string;
  text: string;
  category: string;
  sources: string[];
  next?: string;
  date?: string;
  terms?: string[];
  passages?: { text: string; source: string }[];
};
const normalize = (s:string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const short = (s:string,n=76) => s.length>n?s.slice(0,n-1).trimEnd()+"…":s;

/** A projection of the exact report already approved for this visitor.
 * No lookup of the underlying vault, no inferred relationships and no provider calls.
 * A formula term connects only to its supporting passages; a passage/event connects
 * only to its own explicitly referenced source. */
export function buildBrainCodeScene(report:BrainCodeReport) {
  const records = new Map<string,RecordDetail>();
  const nodes = new Map<string,VisualNode>();
  const edges:VisualEdge[]=[];
  const edgeKeys=new Set<string>();
  const sourceRefs=new Set(report.sources.map(s=>s.ref).filter((s):s is string=>typeof s==="string"));
  const passageIds=new Map<string,string>();
  const connect=(a:string,b:string,kind:string)=>{
    if(a===b||!nodes.has(a)||!nodes.has(b))return;
    const key=JSON.stringify([a,b,kind]);if(edgeKeys.has(key))return;
    edgeKeys.add(key);edges.push({a,b,kind});
  };
  const add=(record:RecordDetail,hits:ZoneHit[],weight=1)=>{
    if(nodes.has(record.id))return;
    records.set(record.id,record);
    const primary=hits[0];
    nodes.set(record.id,{id:record.id,title:record.title,category:record.category,weight,
      color:zone(primary.id).color,point:zonePoint(primary.id,record.id),zones:hits});
  };
  for(const s of report.sources){
    if(!s.ref)continue;
    add({id:"source:"+s.ref,title:s.name,text:[s.type.replaceAll("_"," "),s.basis.replaceAll("_"," "),s.captureDate?"Captured "+s.captureDate:""].filter(Boolean).join(" · "),category:"Source document",sources:[s.ref]},zonesFor("","sources"));
  }
  const passage=(id:string,text:string,source:string|undefined,category:string)=>{
    if(!source||!sourceRefs.has(source)||!text.trim())return undefined;
    const key=JSON.stringify([source,normalize(text)]);
    const existing=passageIds.get(key);if(existing)return existing;
    const nodeId="passage:"+id;
    add({id:nodeId,title:short(text),text,category,sources:[source]},zonesFor(text,category));
    passageIds.set(key,nodeId);connect(nodeId,"source:"+source,"Documented source");
    return nodeId;
  };
  // Formula nodes first in the directory, and exact proof nodes even when those
  // statements were not present in the general-purpose evidence ledger.
  for(const term of report.signature.terms){
    const proof=term.proof.filter(p=>p.source&&sourceRefs.has(p.source)&&p.passage.trim());
    if(!proof.length)continue;
    const id="term:"+term.code;
    const hits:ZoneHit[]=[];
    for(const p of proof)for(const hit of zonesFor(p.passage)){
      if(hit.id!=="observe"&&!hits.some(h=>h.id===hit.id))hits.push(hit);
    }
    add({id,title:term.code+" · "+term.label,text:term.description,category:"Reasoning formula",sources:[...new Set(proof.map(p=>p.source!))],next:term.next,passages:proof.map(p=>({text:p.passage,source:p.source!}))},hits.length?hits.slice(0,4):zonesFor("","sources"),proof.length);
    for(const p of proof){
      const proofId=passage("formula:"+p.id,p.passage,p.source,"Supporting statement");
      if(!proofId)continue;
      const record=records.get(proofId)!;
      record.terms=[...new Set([...(record.terms??[]),term.code+" · "+term.label])];
      connect(id,proofId,"Supporting statement");
    }
  }
  for(const e of report.evidence)passage("evidence:"+e.id,e.passage,e.source,e.category);
  for(const t of report.timeline){
    if(!t.source||!sourceRefs.has(t.source)||!t.event.trim())continue;
    const id="event:"+t.id;
    const date=t.eventDate||t.period||t.sourceLinkedYear;
    const text=[t.event,t.statedReason?"Stated reason: "+t.statedReason:"",t.context?"Context: "+t.context:"",t.alternatives?"Alternatives: "+t.alternatives:"",t.outcome?"Outcome: "+t.outcome:""].filter(Boolean).join("\n\n");
    add({id,title:t.title,text,category:t.kind,sources:[t.source],date},zonesFor(text,t.kind));
    connect(id,"source:"+t.source,"Documented source");
  }
  // Sort by kind for a usable first view; the renderer retains stable positions
  // and prioritizes the selected record and its real links.
  const priority=(n:VisualNode)=>n.id.startsWith("term:")?0:n.id.startsWith("passage:")?1:n.id.startsWith("event:")?2:3;
  return {nodes:[...nodes.values()].sort((a,b)=>priority(a)-priority(b)),edges,records};
}
