import { chartDate } from "./date-reconstruction";
import type { Moment } from "./life-trail";
import { normalizedText } from "./facts-only";
import type { Mindprint } from "./types";

export type BranchKind = "Date evidence" | "Reported link" | "Possible link" | "Same saved source" | "Same year" | "Shared terminology";
export interface EventBranch { moment:Moment; kind:BranchKind; explanation:string }
const common=new Set("professional worked working work career company years year project projects business person people because their there these those during before after about which where started changed decided joined served".split(" "));
const terms=(m:Moment)=>new Set((normalizedText([m.title,m.detail,...(m.terms??[])].join(" ")).match(/[\p{L}]{5,}/gu)??[]).filter(w=>!common.has(w)));
/** Each edge explains its provenance. No chronological or lexical association is a causal inference. */
export function eventBranches(rows:Moment[],event:Moment|undefined):EventBranch[]{
  if(!event)return [];
  const wanted=terms(event);
  const result:EventBranch[]=[];
  for(const m of rows){
    if(m.id===event.id)continue;
    if(m.prior===event.id||event.prior===m.id){
      const note=m.prior===event.id?m.note:event.note;
      result.push({moment:m,kind:note?.reported?"Reported link":"Possible link",explanation:note?.connection||"Linked by the workspace owner."});continue;
    }
    const anchors=event.dateResolution?.anchors??[];
    const reverse=m.dateResolution?.anchors??[];
    if(anchors.some(a=>a.sourceKey===m.sourceKey&&normalizedText(a.quote)===normalizedText(m.detail))||reverse.some(a=>a.sourceKey===event.sourceKey&&normalizedText(a.quote)===normalizedText(event.detail))){result.push({moment:m,kind:"Date evidence",explanation:"An exact saved passage supplies or challenges the date of matching event wording. Inspect the date evidence before confirming."});continue;}
    if(event.sourceKey&&event.sourceKey===m.sourceKey){
      result.push({moment:m,kind:"Same saved source",explanation:"Both records refer to the same saved document. This does not establish causation."});continue;
    }
    if(event.date&&m.date&&event.date.slice(0,4)===m.date.slice(0,4)){
      result.push({moment:m,kind:"Same year",explanation:"Recorded in the same calendar year. Sequence within the year is not assumed."});continue;
    }
    if(event.origin!=="Profile"||m.origin!=="Profile")continue;
    const shared=[...terms(m)].filter(w=>wanted.has(w));
    if(shared.length>=2)result.push({moment:m,kind:"Shared terminology",explanation:"Shared terms: "+shared.slice(0,6).join(", ")+". Context only."});
  }
  const order:BranchKind[]=["Date evidence","Reported link","Possible link","Same saved source","Same year","Shared terminology"];
  return result.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||a.moment.date.localeCompare(b.moment.date)||a.moment.title.localeCompare(b.moment.title));
}

export function savedEventSource(mp:Mindprint,event:Moment|undefined){
  if(!event||event.origin!=="Profile"||!event.sourceKey?.startsWith("saved:"))return undefined;
  const doc=mp.sources.find(s=>"saved:"+s.id===event.sourceKey);
  if(!doc||doc.id==="src_owner_observations"||["meeting_notes","meeting_transcript"].includes(doc.type)||doc.observationType==="inferred")return undefined;
  return doc;
}

export function timelineGroups(rows:Moment[]){
  const groups=new Map<string,Moment[]>();
  for(const m of rows){const key=chartDate(m)?chartDate(m).slice(0,4):"Undated";groups.set(key,[...(groups.get(key)??[]),m]);}
  return [...groups].sort(([a],[b])=>a==="Undated"?1:b==="Undated"?-1:a.localeCompare(b)).map(([year,events])=>({year,events}));
}
export function timelineYear(year:string){return /^\d{4}$/.test(year)?Number(year):null;}
/** A zoom maintains the world point at the pointer rather than jumping to the centre. */
export function anchoredTimelineScroll(scroll:number,anchor:number,oldWidth:number,newWidth:number){
  return Math.max(0,(scroll+anchor)*newWidth/Math.max(1,oldWidth)-anchor);
}
