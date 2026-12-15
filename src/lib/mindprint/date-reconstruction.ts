import type { Moment } from "./life-trail";
import type { Mindprint } from "./types";
import { canonicalSourceUrl,isIdentityBoundSource,normalizedText } from "./facts-only";

export type DateAnchor={year:string;sourceKey:string;sourceName:string;url?:string;quote:string};
export type DateResolution={kind:"source-linked"|"corroborated"|"conflict"|"unresolved";year?:string;anchors:DateAnchor[];reason:string};
const yearPattern=/(?:19|20)\d{2}/;
const action=/\b(?:joined|founded|started|launched|decided|chose|changed|built|left|completed|opened|moved|became|graduated|accepted|created|switched|closed|sold|led|began|expanded|returned|introduced|established|served|worked|appointed|promoted|hired|managed)\b/i;
const unsafe=/\b(?:will|would|could|might|may|never|not|plans? to|expected|projected|target|goal|before|after|until|by|since|if|next)\b/i;
const personal=/\b(?:health|diagnosis|medical|disability|religion|political|sexual|family|children|spouse|married|birth|address|phone|email|password|salary|bereavement)\b/i;
const key=(text:string)=>normalizedText(text).replace(/[^\p{L}\p{N}]+/gu," ").trim();
const eventKey=(text:string)=>key(text.replace(/^(?:in|during)\s+(?:19|20)\d{2}[,\s]+/i,"").replace(/(?:,?\s+(?:in|during)\s+(?:19|20)\d{2})[.!?]?\s*$/i,"").replace(/[.!?]$/,""));
function eventYear(clause:string):string|undefined{
  const years=[...clause.matchAll(/\b(?:19|20)\d{2}\b/g)].map(m=>m[0]);
  if(years.length!==1||Number(years[0])>new Date().getFullYear()||unsafe.test(clause)||!action.test(clause))return;
  const leading=/^(?:in|during)\s+(?:19|20)\d{2}[,\s]+/i.test(clause);
  const trailing=/\s(?:in|during)\s+(?:19|20)\d{2}[.!?]?\s*$/i.test(clause)&&!/\b(?:because|so that|in order to|when|while)\b/i.test(clause);
  return leading||trailing?years[0]:undefined;
}
/** Literal event identity only. Shared vocabulary, an employer's tenure or
 * a web capture date never dates a separate event. No network or model calls. */
export function reconstructEventDates(mp:Mindprint,rows:Moment[]):Map<string,DateResolution>{
  const index=new Map<string,DateAnchor[]>();
  const add=(k:string,a:DateAnchor)=>{const existing=index.get(k)??[];if(!existing.some(x=>x.sourceKey===a.sourceKey&&x.year===a.year))index.set(k,[...existing,a]);};
  for(const doc of mp.sources){
    if(!isIdentityBoundSource(doc,mp)||doc.id==="src_owner_observations"||["meeting_notes","meeting_transcript"].includes(doc.type))continue;
    // Keep sentence boundaries. A year in another sentence is not evidence.
    for(const raw of doc.text.slice(0,200000).split(/(?<=[.!?])\s+|\r?\n+/)){
      const quote=raw.trim();
      if(quote.length>1000||personal.test(quote)||!yearPattern.test(quote))continue;
      const year=eventYear(quote);
      if(!year)continue;
      const k=eventKey(quote);
      if(k.split(" ").length<4)continue;
      const anchor={year,sourceKey:"saved:"+doc.id,sourceName:doc.name,url:doc.url,quote};
      add(k,anchor);
    }
  }
  // Explicit role and organization together, in a dated line, can place an
  // otherwise undated career entry. A title or employer alone never suffices.
  for(const doc of mp.sources){
    if(!isIdentityBoundSource(doc,mp)||doc.id==="src_owner_observations"||["meeting_notes","meeting_transcript"].includes(doc.type))continue;
    for(const raw of doc.text.slice(0,200000).split(/\r?\n/)){
      const quote=raw.trim();
      if(quote.length>300||personal.test(quote))continue;
      const m=/^(.+?)\s+(?:at|@)\s+(.+?)\s*[|·,]\s*((?:19|20)\d{2})(?:\s*[-–—]\s*(?:present|(?:19|20)\d{2}))?\s*$/i.exec(quote);
      if(!m||Number(m[3])>new Date().getFullYear()||m[1].length<4||m[2].length<3)continue;
      add("career:"+key(m[1]+" at "+m[2]),{year:m[3],sourceKey:"saved:"+doc.id,sourceName:doc.name,url:doc.url,quote});
    }
  }
  const out=new Map<string,DateResolution>();
  for(const r of rows){
    if(r.date||r.origin!=="Profile"||personal.test(r.detail))continue;
    const k=eventKey(r.detail);
    const anchors=[...(index.get(k)??[]),...(r.kind==="Career"?index.get("career:"+key(r.detail))??[]:[])];
    const years=[...new Set(anchors.map(a=>a.year))];
    const origins=new Set(anchors.map(a=>a.url?canonicalSourceUrl(a.url):key(a.quote)));
    if(years.length>1)out.set(r.id,{kind:"conflict",anchors,reason:"Matching event statements contain conflicting years. Review the cited passages before placing this event."});
    else if(years.length===1)out.set(r.id,{kind:origins.size>=2?"corroborated":"source-linked",year:years[0],anchors,reason:origins.size>=2?"Matching event wording and year appear in multiple distinct saved sources. Source independence is not established.":"One saved source explicitly dates the matching event. Confirm this placement; no capture timestamp was used."});
    else out.set(r.id,{kind:"unresolved",anchors:[],reason:"No saved passage explicitly dates this exact event. Ask for its date or a dated account."});
  }
  return out;
}
export function chartDate(m:Moment|undefined):string{return m?.date||m?.dateResolution?.year||"";}
export function dateLabel(m:Moment):string{return m.period||m.date||(m.dateResolution?.year?m.dateResolution.year+" (source-linked)":"Undated");}
