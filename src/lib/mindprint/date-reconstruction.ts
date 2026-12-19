import type { Moment } from "./life-trail";
import type { Mindprint } from "./types";
import { canonicalSourceUrl,isIdentityBoundSource,normalizedText } from "./facts-only";
import { statedSpan,roleSpans,matchRoleSpan,roleContextFor,publishedDate,datingSources,dayLabel,monthLabel,withScheme } from "./trail-dating";

export type DateAnchor={year:string;sourceKey:string;sourceName:string;url?:string;quote:string};
/** stated: a range written in the record itself. role-match: a dated role line
 * in another saved record names the same title and organization. said-on: the
 * page's own publication date, which dates the statement, not the event. */
export type DateResolution={kind:"source-linked"|"corroborated"|"conflict"|"unresolved"|"stated"|"role-match"|"role-context"|"said-on";recordedOn?:string;year?:string;start?:string;end?:string;open?:boolean;saidOn?:string;anchors:DateAnchor[];reason:string;next?:string};
const yearPattern=/(?:19|20)\d{2}/;
const action=/\b(?:joined|founded|started|launched|decided|chose|changed|built|left|completed|opened|moved|became|graduated|accepted|created|switched|closed|sold|led|began|expanded|returned|introduced|established|served|worked|appointed|promoted|hired|managed)\b/i;
const unsafe=/\b(?:will|would|could|might|may|never|not|plans? to|expected|projected|target|goal|before|after|until|by|since|if|next)\b/i;
const personal=/\b(?:health|diagnosis|medical|disability|religion|political|sexual|family(?![\s-](?:business|owned|run|company|firm|office))|children|spouse|married|birth|address|phone|email|password|salary|bereavement)\b/i;
const key=(text:string)=>normalizedText(text).replace(/[^\p{L}\p{N}]+/gu," ").trim();
// Normalize the date phrase only for literal comparison. Preserve the full quote.
const normalizeMilestone=(text:string)=>text.replace(/\b(in|during|on)\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(?:(?:[12]?\d|3[01])(?:st|nd|rd|th)?,?\s+)?((?:19|20)\d{2})\b/gi,"in $2");
const eventKey=(text:string)=>key(normalizeMilestone(text).replace(/^(?:in|during)\s+(?:19|20)\d{2}[,\s]+/i,"").replace(/(?:,?\s+(?:in|during)\s+(?:19|20)\d{2})[.!?]?\s*$/i,"").replace(/[.!?]$/,""));
function eventYear(clause:string):string|undefined{
  clause=normalizeMilestone(clause);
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
  const spans=roleSpans(mp);
  const pages=new Map(datingSources(mp).map(s=>["saved:"+s.id,s]));
  const published=new Map<string,ReturnType<typeof publishedDate>>();
  const pub=(k?:string)=>{if(!k)return;if(!published.has(k)){const s=pages.get(k);published.set(k,s?publishedDate(s):undefined);}return published.get(k);};
  for(const r of rows){
    if(r.date||r.dateResolution||r.origin!=="Profile"||personal.test(r.detail))continue;
    const p=r.id.startsWith("appearance_")?pub(r.sourceKey):undefined;
    if(p){const doc=pages.get(r.sourceKey!)!;out.set(r.id,{kind:"said-on",year:p.date.slice(0,4),saidOn:p.date,anchors:[{year:p.date.slice(0,4),sourceKey:r.sourceKey!,sourceName:doc.name,url:withScheme(doc.url),quote:p.quote}],reason:"The page states it was published "+dayLabel(p.date)+". This is the date of the appearance."});continue;}
    const own=statedSpan(r.detail);
    if(own){const doc=r.sourceKey?pages.get(r.sourceKey):undefined;out.set(r.id,{kind:"stated",year:own.start.slice(0,4),start:own.start,end:own.end,open:own.open,anchors:[{year:own.start.slice(0,4),sourceKey:r.sourceKey??"",sourceName:r.source,url:withScheme(doc?.url??r.url),quote:own.quote}],reason:"The record itself states "+own.label+"."});continue;}
    if(r.kind==="Career"||r.kind==="Education"){
      const hit=matchRoleSpan(r.title+" "+r.detail,spans,r.title);
      if(hit.spans.length){
        const anchors=hit.spans.map(h=>({year:h.start.slice(0,4),sourceKey:h.sourceKey,sourceName:h.sourceName,url:h.url,quote:h.quote}));
        if(hit.conflict){out.set(r.id,{kind:"conflict",anchors,reason:"Dated role lines for this title and organization give different start dates. Review both before placing it.",next:"Which start date is right: "+[...new Set(hit.spans.map(h=>h.label))].join(" or ")+"?"});continue;}
        const h=hit.spans[0];
        const origins=new Set(hit.spans.map(x=>x.url?canonicalSourceUrl(x.url):x.sourceKey));
        out.set(r.id,{kind:"role-match",year:h.start.slice(0,4),start:h.start,end:h.end,open:h.open,anchors,reason:"A dated role line"+(origins.size>1?" in "+origins.size+" saved records":"")+" names this title and organization: "+h.label+"."});continue;
      }
    }
  }
  for(const r of rows){
    if(r.date||r.dateResolution||out.has(r.id)||r.origin!=="Profile"||personal.test(r.detail))continue;
    const k=eventKey(r.detail);
    const anchors=[...(index.get(k)??[]),...(r.kind==="Career"?index.get("career:"+key(r.detail))??[]:[])];
    const years=[...new Set(anchors.map(a=>a.year))];
    const origins=new Set(anchors.map(a=>a.url?canonicalSourceUrl(a.url):key(a.quote)));
    if(years.length>1)out.set(r.id,{kind:"conflict",anchors,reason:"Matching event statements contain conflicting years. Review the cited passages before placing this event."});
    else if(years.length===1)out.set(r.id,{kind:origins.size>=2?"corroborated":"source-linked",year:years[0],anchors,reason:origins.size>=2?"Matching event wording and year appear in multiple distinct saved sources. Source independence is not established.":"One saved source explicitly dates the matching event. Confirm this placement; no capture timestamp was used."});
    else{
      {
        const contextDoc=r.sourceKey?pages.get(r.sourceKey):undefined;
        const contexts=(r.kind==="Work"||r.kind==="Decision")?Array.from(pages.values()).flatMap(doc=>roleContextFor(doc,r.detail,spans)):[];
        if(contexts.length){
          const contextAnchors=contexts.map(h=>({year:h.start.slice(0,4),sourceKey:h.sourceKey,sourceName:h.sourceName,url:h.url,quote:h.quote}));
          const periods=new Set(contexts.map(h=>h.start+"|"+(h.end??"")+"|"+!!h.open));
          if(periods.size!==1){
            out.set(r.id,{kind:"conflict",anchors:contextAnchors,reason:"The same responsibility appears under different dated role periods. No single period can be established.",next:"Which role period applies to this record?"});continue;
          }
          const h=contexts[0];
          out.set(r.id,{kind:"role-context",year:h.start.slice(0,4),start:h.start,end:h.end,open:h.open,anchors:contextAnchors,reason:"The matching saved passage is listed under the dated role "+h.title+" at "+h.org+". Its likely context is "+h.label+". The precise date of the activity is not stated.",next:"Confirm the activity date if a more precise placement is needed."});continue;
        }
        const p=pub(r.sourceKey);const doc=contextDoc;
        if(p&&doc){out.set(r.id,{kind:"said-on",year:p.date.slice(0,4),saidOn:p.date,anchors:[{year:p.date.slice(0,4),sourceKey:r.sourceKey!,sourceName:doc.name,url:withScheme(doc.url),quote:p.quote}],reason:"Placed on the date this page was published ("+dayLabel(p.date)+"). That dates when it was said, not when the event happened.",next:"When did this happen? A dated account would move it to its event date."});continue;}
        const capture=contextDoc?.date?.slice(0,10);
        const recordedOn=capture&&/^\d{4}-\d{2}-\d{2}$/.test(capture)&&Number.isFinite(Date.parse(capture))?capture:undefined;
        out.set(r.id,{kind:"unresolved",recordedOn,anchors:[],reason:recordedOn?"Saved source captured "+dayLabel(recordedOn)+". This date belongs to the source.":"This passage is grouped by subject. Add a dated source to place it on the timeline.",next:"When did “"+r.title+"” happen, and what record shows it?"});
      }
    }
  }
  return out;
}
export function chartDate(m:Moment|undefined):string{const d=m?.dateResolution;return (m?.date&&/^(19|20)\d{2}/.test(m.date)?m.date:"")||(d&&d.kind!=="conflict"?d.saidOn||d.start||d.year:"")||"";}
const spanLabel=(d:DateResolution)=>d.start?monthLabel(d.start)+(d.open?" – present":d.end&&d.end!==d.start?" – "+monthLabel(d.end):""):d.year??"";
export const methodLabel:Record<DateResolution["kind"],string>={"source-linked":"source-linked",corroborated:"corroborated","stated":"stated in record","role-match":"matched dated role","role-context":"estimated role period","said-on":"date said",conflict:"conflicting dates",unresolved:"needs a date"};
export function dateLabel(m:Moment):string{
  const stated=[m.period,m.date].find(value=>value&&/\b(?:19|20)\d{2}\b|\bpresent\b/i.test(value));
  if(stated)return stated;
  const d=m.dateResolution;
  if(d?.kind==="conflict")return "Conflicting dates";
  if(!d?.year)return d?.recordedOn?"Source captured "+dayLabel(d.recordedOn):"Source context";
  return d.kind==="said-on"?(m.id.startsWith("appearance_")?"Published ":"Said ")+dayLabel(d.saidOn!):spanLabel(d)+" ("+methodLabel[d.kind]+")";
}

