import type { SceneRecord } from "./intelligence-view";
import type { TrailNote } from "./trail-notes";
import { normalizedText } from "./facts-only";

/** These are observable language features, not traits, mental states, or measured brain regions.
 * Coordinates name illustrative functional zones in the visual interface only. */
export const PATTERNS=[
  {id:"reason",label:"Stated reasons",color:"#ffbf69",x:.63,y:.26,z:1,rule:/\b(?:because|in order to|so that|the reason (?:is|was)|due to)\b/i,question:"What evidence supports the reason, and what other explanation is possible?"},
  {id:"alternatives",label:"Options & trade-offs",color:"#bf9aff",x:.25,y:.53,z:1,rule:/\b(?:instead of|rather than|compared (?:with|to)|trade[- ]offs?|alternatives?|weigh(?:ed|ing)?|versus)\b/i,question:"What alternative did you consider, and what would make it preferable?"},
  {id:"evidence",label:"Evidence & checking",color:"#57d9ff",x:-.18,y:.47,z:1,rule:/\b(?:evidence|verified|verify|confirm(?:ed)?|measured|measurements?|test(?:ed|ing)?|data showed|records show|customer feedback)\b/i,question:"Which record could confirm or disprove the claim?"},
  {id:"plans",label:"Plans & actions",color:"#65e9ac",x:.62,y:-.12,z:1,rule:/\b(?:next step|plan(?:ned)? to|intend to|will (?:test|review|measure|try|build|start|check)|action items?|deadline|decided to)\b/i,question:"What is the next action, and when will you review the result?"},
  {id:"outcomes",label:"Reported outcomes",color:"#8faaff",x:-.62,y:.04,z:1,rule:/\b(?:result(?:ed)? in|as a result|outcome|improved|reduced|increased|achieved|completed|learned from)\b/i,question:"What changed, and what record shows the result?"},
  {id:"uncertainty",label:"Questions & uncertainty",color:"#ff90bb",x:-.12,y:-.37,z:1,rule:/\b(?:not sure|uncertain|might|could|possible|hypothesis|what if|whether|unknown|need to find out)\b/i,question:"What is still unknown, and what is the smallest useful check?"},
] as const;
export type PatternId=typeof PATTERNS[number]["id"];
export type PatternMatch={id:PatternId;marker:string};
export function languageMarkers(text:string):PatternMatch[]{
  return PATTERNS.flatMap(p=>{const m=text.match(p.rule);return m?[{id:p.id,marker:m[0]}]:[]});
}
export type PatternEntry={id:string;text:string;source:string;sourceKey?:string;dateLabel?:string;recordId?:string;noteId?:string;markers:PatternMatch[]};
export function recordPatternEntries(records:readonly SceneRecord[]):PatternEntry[]{
  const seen=new Set<string>();
  return records.flatMap(r=>{
    if(!r.id.startsWith("passage:")||!r.sourceKey||r.provenance==="review prompt"||r.provenance==="synthetic demo"||r.sourceKey==="saved:src_owner_observations")return [];
    const k=normalizedText(r.detail);
    if(seen.has(k))return [];
    seen.add(k);
    const markers=languageMarkers(r.detail);
    return markers.length?[{id:r.id,recordId:r.id,text:r.detail,source:r.sourceName,sourceKey:r.sourceKey,dateLabel:r.dateLabel,markers}]:[];
  });
}
export function selfPatternEntries(notes:readonly TrailNote[]|undefined,profileId:string):PatternEntry[]{
  return (notes??[]).filter(n=>n.mindprintId===profileId&&n.reflection===true&&!n.deleted)
    .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
    .map(n=>({id:n.id,noteId:n.id,text:n.event,source:"Your saved statement",dateLabel:"Conversation recorded "+n.updatedAt.slice(0,10),markers:languageMarkers(n.event)}));
}
export function summarizePatterns(entries:readonly PatternEntry[]){
  return PATTERNS.map(p=>({...p,entries:entries.filter(e=>e.markers.some(m=>m.id===p.id))}));
}
export function patternPoint(text:string,fallback:{x:number;y:number;z:number},id:string){
  const matches=languageMarkers(text);
  const p=PATTERNS.find(p=>p.id===matches[0]?.id);
  if(!p)return fallback;
  let h=2166136261;for(const c of id)h=Math.imul(h^c.charCodeAt(0),16777619);
  const u=h>>>0,j=(u%127)/126-.5,k=((u>>>12)%127)/126-.5;
  return {x:p.x+j*.20,y:p.y+k*.18,z:p.z};
}
