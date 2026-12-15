import type {BrainCodeReport} from "./brain-code-report";
import type {VisualNode,VisualEdge} from "../../components/mp/evidence-brain";
import {zone,zonePoint,zonesFor,type ZoneHit} from "./brain-zones";

type Source=BrainCodeReport["sources"][number];
export type WebsiteBrainRecord={
  id:string;
  kind:"formula"|"evidence"|"event"|"source";
  title:string;
  text:string;
  category:string;
  sources:Source[];
  next?:string;
  date?:string;
  basis?:string;
};
const norm=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const short=(s:string,n=68)=>s.length>n?s.slice(0,n-1).trimEnd()+"…":s;

/** Build the scene entirely from the already-authorized report. No vault,
 * new provider requests, synthetic records, or inferred relationship edges. */
export function buildWebsiteBrainGraph(report:BrainCodeReport){
  const records=new Map<string,WebsiteBrainRecord>();
  const nodes:VisualNode[]=[];
  const edges:VisualEdge[]=[];
  const edgeKeys=new Set<string>();
  const sources=new Map(report.sources.map(s=>[s.ref,s]));
  const passages=new Map<string,string>();
  const getSources=(refs:readonly (string|undefined)[])=>[...new Set(refs)].flatMap(ref=>ref&&sources.has(ref)?[sources.get(ref)!]:[]);
  function add(record:WebsiteBrainRecord,zones:ZoneHit[],weight=1){
    if(records.has(record.id))return;
    const first=zones[0]??{id:"observe" as const,why:"Saved source material"};
    records.set(record.id,record);
    nodes.push({id:record.id,title:record.title,category:record.category,color:zone(first.id).color,point:zonePoint(first.id,record.id),zones,weight});
  }
  function connect(a:string,b:string,kind:string){
    if(a===b||!records.has(a)||!records.has(b))return;
    const key=[a,b].sort().join("\u0000");
    if(edgeKeys.has(key))return;
    edgeKeys.add(key);edges.push({a,b,kind});
  }
  function sourceNode(source:Source){
    const id="source:"+source.ref;
    add({id,kind:"source",title:short(source.name),text:source.name,category:"Original source",sources:[source],basis:source.basis,date:source.captureDate||undefined},zonesFor("","sources"));
    return id;
  }
  function passage(text:string,source:Source,category:string){
    const key=source.ref+"\u0000"+norm(text);
    if(!text.trim())return undefined;
    const existing=passages.get(key);
    if(existing)return existing;
    const id="passage:"+passages.size;
    passages.set(key,id);
    add({id,kind:"evidence",title:short(text),text,category,sources:[source],basis:source.basis},zonesFor(text,category));
    connect(id,sourceNode(source),"Original source");
    return id;
  }
  // Formula terms are deliberately first so a small screen opens on real
  // reasoning themes. Their positions derive from their approved proof, not
  // the explanatory text or a fabricated cognitive score.
  for(const term of report.signature.terms){
    const proofs=term.proof.filter(p=>sources.has(p.source??"")&&p.passage.trim());
    if(!proofs.length)continue;
    const id="formula:"+term.code;
    const hits=new Map<string,ZoneHit>();
    for(const p of proofs)for(const z of zonesFor(p.passage))if(!hits.has(z.id))hits.set(z.id,z);
    const zones=[...hits.values()].filter(z=>z.id!=="observe").slice(0,4);
    add({id,kind:"formula",title:term.code+" · "+term.label,text:term.description,category:"Documented reasoning theme",sources:getSources(proofs.map(p=>p.source)),next:term.next},zones.length?zones:zonesFor("","sources"),proofs.length);
    for(const p of proofs){
      const ref=p.source;
      const source=ref?sources.get(ref):undefined;
      if(source){const proof=passage(p.passage,source,"Supporting statement");if(proof)connect(id,proof,"Supporting statement");}
    }
  }
  for(const e of report.evidence){
    const source=sources.get(e.source);
    if(source)passage(e.passage,source,e.category);
  }
  const seenEvents=new Set<string>();
  for(const event of report.timeline){
    const linked=getSources([event.source]);
    const key=linked.map(s=>s.ref).join("+")+"\u0000"+norm(event.event);
    if(!linked.length||!event.event.trim()||seenEvents.has(key))continue;
    seenEvents.add(key);
    const id="event:"+event.id;
    const detail=[event.event,event.statedReason&&"Stated reason: "+event.statedReason,event.context&&"Context: "+event.context,event.alternatives&&"Alternatives: "+event.alternatives,event.outcome&&"Outcome: "+event.outcome].filter(Boolean).join("\n\n");
    add({id,kind:"event",title:short(event.title),text:detail,category:"Recorded "+event.kind.toLowerCase(),sources:linked,date:event.eventDate||event.period||event.sourceLinkedYear||undefined,basis:event.dateReview?.reason},zonesFor(event.event,event.kind));
    for(const source of linked)connect(id,sourceNode(source),"Cited event source");
  }
  for(const source of report.sources)sourceNode(source);
  const defaultId=nodes.find(n=>records.get(n.id)?.kind==="formula")?.id??nodes.find(n=>records.get(n.id)?.kind==="evidence")?.id??nodes.find(n=>records.get(n.id)?.kind==="event")?.id??nodes[0]?.id;
  return {records,nodes,edges,defaultId};
}
