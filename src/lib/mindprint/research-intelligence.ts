import type { Mindprint } from "./types";
import { isIdentityBoundSource } from "./facts-only";
import type { FlowSource } from "./research-flow";
import { LAYERS, type SceneRecord, type IntelligenceScene } from "./intelligence-view";
import { languageMarkers,PATTERNS } from "./reasoning-patterns";
import { zonesFor,zonePoint } from "./brain-zones";
import type { VisualNode, VisualEdge } from "../../components/mp/evidence-brain";

/** Exact capture IDs, not URLs, names or semantic similarity, join the two views. */
export function sourceForFlow(scene:IntelligenceScene,source:FlowSource):SceneRecord|undefined{
  return source.sourceKey ? scene.records.find(r=>r.layer==="sources"&&r.sourceKey===source.sourceKey):undefined;
}
export function sourceRecordCount(scene:Pick<IntelligenceScene,"records">,key:string):number{
  return scene.records.filter(r=>r.sourceKey===key&&r.layer!=="sources").length;
}
const hash=(s:string)=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
/** The brain is another projection of the same filtered evidence. No fictitious
 * relationships or inferred psychological labels. Only exact-capture edges. */
export function intelligenceBrain(records:SceneRecord[],selectedId:string|null){
  const eligible=records.filter(r=>r.provenance!=="review prompt"&&r.layer!=="review");
  const selected=eligible.find(r=>r.id===selectedId);
  const rank=(r:SceneRecord)=>r.id===selectedId?0:selected?.sourceKey&&r.sourceKey===selected.sourceKey?1:r.layer==="sources"?2:3;
  const ordered=[...eligible].sort((a,b)=>rank(a)-rank(b)||a.id.localeCompare(b.id));
  const picked=new Map<string,SceneRecord>();
  const byCapture=new Map(eligible.filter(r=>r.layer==="sources"&&r.sourceKey).map(r=>[r.sourceKey!,r]));
  const add=(r:SceneRecord)=>{if(picked.has(r.id)||picked.size>=64)return;const source=r.sourceKey?byCapture.get(r.sourceKey):undefined;if(source&&source.id!==r.id&&!picked.has(source.id)){if(picked.size>=63)return;picked.set(source.id,source);}picked.set(r.id,r);};
  if(selected)add(selected);
  // Prefer evidence paired with its source, not a wall of unconnected source nodes.
  for(const r of ordered.filter(r=>r.layer!=="sources"))add(r);
  for(const r of ordered)add(r);
  const chosen=[...picked.values()];
  const nodes:VisualNode[]=chosen.map(r=>{
    const h=hash(r.id),layer=LAYERS.find(l=>l.id===r.layer)!;
    void h;
    // Each record sits in the functional zone its own words or record type name.
    // A generated English title is navigation text, never a fresh evidence signal.
    const zones=zonesFor(r.layer==="sources"?"":r.generatedTitle?r.detail:r.title+" "+r.detail,r.layer);
    const pattern=r.id.startsWith("passage:")?PATTERNS.find(p=>p.id===languageMarkers(r.detail)[0]?.id):undefined;
    return {id:r.id,title:r.title,category:pattern?.label??layer.label,color:pattern?.color??layer.color,weight:r.layer==="sources"?sourceRecordCount({records:eligible},r.sourceKey??""):1,point:zonePoint(zones[0].id,r.id),zones};
  });
  const sources=new Map(chosen.filter(r=>r.layer==="sources"&&r.sourceKey).map(r=>[r.sourceKey!,r.id]));
  const edges:VisualEdge[]=chosen.flatMap(r=>{
    const id=r.sourceKey?sources.get(r.sourceKey):undefined;
    return id&&id!==r.id?[{a:r.id,b:id,kind:"Exact saved source",dashed:false}]:[];
  });
  return {nodes,edges,availableCount:eligible.length};
}

export type IntelligenceBrainSnapshot={records:SceneRecord[];graph:ReturnType<typeof intelligenceBrain>};
/** Keep an existing sampled field unchanged when inspecting one of its visible records.
 * Actual evidence/filter changes or an external selection outside the sample may rebuild it. */
export function retainIntelligenceBrain(records:SceneRecord[],selectedId:string|null,prior?:IntelligenceBrainSnapshot|null):IntelligenceBrainSnapshot{
  if(prior?.records===records&&(!selectedId||prior.graph.nodes.some(n=>n.id===selectedId)||!records.some(r=>r.id===selectedId&&r.layer!=="review"&&r.provenance!=="review prompt")))return prior;
  return {records,graph:intelligenceBrain(records,selectedId)};
}

/** Read only the selected professional capture in this authenticated workspace.
 * Private observation and meeting materials remain in their original tools. */
export function captureDocument(mp:Mindprint,key:string|undefined){
  if(!key?.startsWith("saved:"))return undefined;
  const doc=mp.sources.find(s=>"saved:"+s.id===key);
  return doc&&doc.id!=="src_owner_observations"&&!["meeting_notes","meeting_transcript"].includes(doc.type)&&isIdentityBoundSource(doc,mp)?doc:undefined;
}
