import type {BrainCodeReport} from "./brain-code-report";
import type {VisualNode,VisualEdge} from "../../components/mp/evidence-brain";
import {zone,zonePoint,zonesFor,type ZoneHit} from "./brain-zones";
import {normalizedText} from "./facts-only";

export type WebsiteBrainRecord={
  id:string;title:string;category:string;detail:string;
  source?:string;url?:string;date?:string;next?:string;
  basis?:string;formula?:string;
};
const clean=(v:string)=>v.replace(/\s+/g," ").trim();
const shorten=(v:string,max=88)=>v.length<=max?v:v.slice(0,max-1).replace(/\s+\S*$/,"")+"…";

/** Only consume the already-authorized report payload. The graph is a visual
 * index of exact passages, formula proofs and source links, not a brain scan. */
export function websiteEvidenceBrain(report:BrainCodeReport){
  const nodes:VisualNode[]=[],edges:VisualEdge[]=[],records=new Map<string,WebsiteBrainRecord>();
  const sources=new Map(report.sources.map(s=>[s.ref,s]));
  const passages=new Map<string,string>();
  const connections=new Set<string>();
  const connect=(a:string,b:string,kind:string)=>{
    if(a===b||!records.has(a)||!records.has(b))return;
    const key=JSON.stringify([a,b].sort());
    if(connections.has(key))return;
    connections.add(key);edges.push({a,b,kind});
  };
  const add=(record:WebsiteBrainRecord,zones:ZoneHit[],weight=1)=>{
    if(records.has(record.id)||!zones.length)return;
    records.set(record.id,record);
    nodes.push({id:record.id,title:record.title,category:record.category,color:zone(zones[0].id).color,
      weight,point:zonePoint(zones[0].id,record.id),zones});
  };
  const sourceNode=(ref:string|undefined)=>{
    if(!ref)return undefined;
    const s=sources.get(ref);
    if(!s)return undefined;
    const id="source:"+ref;
    add({id,title:s.name,category:"Source",detail:"Saved professional source: "+s.name,source:ref,url:s.url,date:s.captureDate,basis:s.basis},[{id:"observe",why:"Saved source reference"}]);
    return id;
  };
  const addPassage=(ref:string|undefined,raw:string,category:string,preferredId:string)=>{
    const s=ref?sources.get(ref):undefined,detail=clean(raw);
    if(!s||!detail)return undefined;
    const key=JSON.stringify([ref,normalizedText(detail)]);
    const existing=passages.get(key);
    if(existing)return existing;
    const id="passage:"+preferredId;
    add({id,title:shorten(detail),category,detail,source:ref,url:s.url,date:s.captureDate,basis:s.basis},zonesFor(detail));
    passages.set(key,id);
    const source=sourceNode(ref);
    if(source)connect(id,source,"Exact cited source");
    return id;
  };
  // Reasoning terms link to their actual approved supporting passages.
  for(const term of report.signature.terms){
    const proof=term.proof.flatMap(p=>{
      const id=addPassage(p.source,p.passage,"Supporting statement",p.id);
      return id?[{id,text:p.passage}]:[];
    });
    if(!proof.length)continue;
    const hits=new Map<ZoneHit["id"],ZoneHit>();
    for(const p of proof)for(const h of zonesFor(p.text))if(!hits.has(h.id))hits.set(h.id,h);
    const id="formula:"+term.code;
    add({id,title:term.label,category:"Reasoning formula · "+term.code,detail:term.description,next:term.next,formula:term.code},[...hits.values()].slice(0,4),proof.length);
    for(const p of proof)connect(id,p.id,"Exact supporting statement");
  }
  for(const e of report.evidence)addPassage(e.source,e.passage,e.category,e.id);
  for(const [i,event] of report.timeline.entries()){
    if(!event.source||!sources.has(event.source))continue;
    const detail=clean(event.event);
    if(!detail)continue;
    const existing=passages.get(JSON.stringify([event.source,normalizedText(detail)]));
    if(existing)continue;
    const id="event:"+i;
    const s=sources.get(event.source)!;
    add({id,title:shorten(clean(event.title)||detail),category:event.kind,detail,
      source:event.source,url:s.url,date:event.eventDate||event.period||event.sourceLinkedYear,basis:s.basis},
      zonesFor(detail,event.kind));
    const source=sourceNode(event.source);
    if(source)connect(id,source,"Exact cited source");
    passages.set(JSON.stringify([event.source,normalizedText(detail)]),id);
  }
  for(const s of report.sources)sourceNode(s.ref);
  // Formula first, then passages and source records. The renderer keeps all
  // records searchable while limiting visible markers for performance.
  const ranked=[...nodes].sort((a,b)=>Number(!a.id.startsWith("formula:"))-Number(!b.id.startsWith("formula:")));
  return {nodes:ranked,edges,records,initialId:ranked.find(n=>n.id.startsWith("formula:"))?.id??ranked[0]?.id};
}
