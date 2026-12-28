import type { Mindprint, CompanyGoldenReport, SourceDocument } from "./types";
import { workspaceContext, resolveWorkspaceIntent } from "./intent-workspace";
import { buildReasoningReview, comparisonNote } from "./adaptive-reasoning";
import { factsOnlyMindprint, canonicalSourceUrl, hasReportValue, normalizedText, isStructuredProfessionalRecord, isAttributedSpeech, isSubstantivePassage } from "./facts-only";
import { withRecoveredProfessionalFacts } from "./dossier-recovery";
import { isResearchSearchPreview } from "./research-source-provenance";
import { resumeSections } from "./professional-facts";
import { contextualLink, contextTerms } from "./adaptive-context";
import { passageTitle } from "./evidence-record-title";
import { isPageBoilerplate,isNavigationRun,inPublisherSection,statedSpan } from "./trail-dating";

export const LAYERS = [
  { id:"history", label:"Career & education", short:"Career", description:"Documented roles, organizations and education", color:"#eea36d" },
  { id:"communication", label:"Communication", short:"Communication", description:"Source-traceable professional communication records", color:"#70c9ff" },
  { id:"decisions", label:"Decisions & reasons", short:"Decisions", description:"Recorded decisions, reasons and purposes", color:"#df8757" },
  { id:"work", label:"Projects & execution", short:"Work", description:"Documented work, responsibilities and projects", color:"#6ce2b7" },
  { id:"affiliations", label:"Professional affiliations", short:"Affiliations", description:"Documented organizations and professional roles", color:"#bc9dff" },
  { id:"business", label:"Business context", short:"Business", description:"Documented company context and linked Golden Reports, separate from personal evidence", color:"#f3cc77" },
  { id:"sources", label:"Source documents", short:"Sources", description:"Saved documents linked to professional records", color:"#d9d9d4" },
  { id:"review", label:"Investigation", short:"Review", description:"Evidence gaps and recorded accounts to examine", color:"#ff6974" },
] as const;
export type LayerId = typeof LAYERS[number]["id"];
export const ALL_LAYERS: LayerId[] = LAYERS.map(l=>l.id);
export type SceneRecord = {
  id:string; layer:LayerId; title:string; detail:string;
  /** Display heading only; not evidence text or a translation. */
  generatedTitle?:true;
  provenance:"source-traceable"|"user-supplied"|"linked business record"|"review prompt"|"synthetic demo";
  sourceName:string; sourceKey?:string; url?:string;
  year:number|null; dateLabel?:string;
  terms:string[];
  comparison?: {value:string; record:string; sourceName:string; url?:string}[];
};
export type IntelligenceScene = { scope:string; name:string; demo:boolean; records:SceneRecord[]; minYear:number|null; maxYear:number|null };
export type SceneFilter = { layers:LayerId[]; focus:LayerId|null; through:number|null; includeUndated:boolean; query:string };
export const defaultSceneFilter = ():SceneFilter => ({layers:[...ALL_LAYERS],focus:null,through:null,includeUndated:true,query:""});
const safeUrl = (value?:string) => {
  try { if(!value?.trim())return undefined; const v=value.trim(); const u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(v)?v:/^[\w-]+(?:\.[\w-]+)+(?:[/?#]|$)/.test(v)?"https://"+v:"invalid:"); return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:undefined; } catch {return undefined;}
};
const ROLE_LINE=/^[-*]?\s*(.{3,90}?)\s+(?:@|at)\s+(.{3,100}?)\s*\(([^)]{4,40})\)\s*\.?$/;
const bounded = (s:string|undefined,n=900) => (s??"").trim().slice(0,n);
const clean = (s:string|undefined) => (s??"").replace(/\s+/g," ").trim();
export function recordedYear(value?:string):number|null {
  // A stored record date is metadata, never proof of when an event occurred.
  const m=/^((?:19|20)\d{2})(?:-\d{2}(?:-\d{2}(?:T.*)?)?)?$/.exec((value??"").trim());
  if(!m)return null;
  if(value!.length>4 && !Number.isFinite(Date.parse(value!)))return null;
  return Number(m[1]);
}
const periodYear = (value:string) => {
  const m=/\b((?:19|20)\d{2})\b/.exec(value);
  return m?Number(m[1]):null;
};
// Exact saved captures are the graph edges; repeated URLs are not independent corroboration.
const documentKey = (s:SourceDocument) => "saved:"+s.id;
const personal = /\b(?:home address|personal phone|personal email|medical diagnos\w*|social security number|private finances|sexual orientation|religious beliefs|political beliefs)\b/i;

export function buildIntelligenceScene(mp:Mindprint, linkedReports:readonly {report:CompanyGoldenReport;workspaceName?:string}[]):IntelligenceScene {
  const ctx=workspaceContext(mp);
  const verified=factsOnlyMindprint(withRecoveredProfessionalFacts(mp));
  const docs=new Map(verified.sources.filter(s=>s.observationType!=="inferred"&&!isResearchSearchPreview(s)).map(s=>[s.id,s]));
  const byUrl=new Map<string,SourceDocument[]>();
  const docsByKey=new Map<string,SourceDocument>();
  for(const s of docs.values()) {
    const k=documentKey(s); if(!docsByKey.has(k))docsByKey.set(k,s);
    if(!safeUrl(s.url))continue;
    const urlKey=canonicalSourceUrl(s.url!);
    byUrl.set(urlKey,[...(byUrl.get(urlKey)??[]),s]);
  }
  const records:SceneRecord[]=[];
  const ids=new Set<string>();
  const add=(r:SceneRecord)=>{
    if(ids.has(r.id)||!r.title.trim()||!r.detail.trim()||personal.test(r.title+" "+r.detail))return;
    ids.add(r.id);records.push({...r,provenance:mp.demo?"synthetic demo":r.provenance,title:bounded(r.title,160),detail:bounded(r.detail,1800)});
  };
  const fromSource=(s:SourceDocument)=>({
    sourceName:bounded(s.name,180),sourceKey:documentKey(s),url:safeUrl(s.url),
    provenance:s.observationType==="user_provided"?"user-supplied" as const:"source-traceable" as const,
  });
  const dateInfo=(s:SourceDocument)=>{
    const year=recordedYear(s.date);return {year,dateLabel:year===null?undefined:"Saved source date: "+s.date.slice(0,10)};
  };
  for(const f of ctx.findings) {
    const s=docs.get(f.evidence.sourceId);
    if(!s||!normalizedText(s.text).includes(normalizedText(f.evidence.rawExcerpt)))continue;
    if(isPageBoilerplate(f.evidence.rawExcerpt)||isNavigationRun(f.evidence.rawExcerpt)||inPublisherSection(s.text,f.evidence.rawExcerpt,mp.subject.name))continue;
    // "Board Chair @ Org (October 2016 - September 2019)" is a dated role, not a decision.
    const role=ROLE_LINE.exec(f.evidence.rawExcerpt.trim());const roleSpan=role?statedSpan(role[3]):undefined;
    if(role&&roleSpan){add({id:"passage:"+f.evidence.id,layer:"history",title:role[1].trim(),detail:role[1].trim()+" at "+role[2].trim()+" · "+roleSpan.quote,...fromSource(s),year:Number(roleSpan.start.slice(0,4)),dateLabel:"Recorded period: "+roleSpan.quote,terms:[role[1].trim(),role[2].trim()]});continue;}
    const layer:LayerId=f.link?.kind==="stated reason"||f.link?.kind==="stated purpose"||f.evidence.category==="decision"?"decisions":
      ["communication","language"].includes(f.evidence.category)?"communication":"work";
    const label=passageTitle({text:f.evidence.rawExcerpt,topic:f.topic,relation:f.link?.kind,number:records.length+1});
    add({id:"passage:"+f.evidence.id,layer,title:label,generatedTitle:true,detail:f.evidence.rawExcerpt,...fromSource(s),...dateInfo(s),terms:f.terms});
  }
  // Background fields need literal traceability; unverified dates are omitted.
  const literalIn=(s:SourceDocument,fields:string[])=>fields.every(v=>hasReportValue(v)&&normalizedText(s.text).includes(normalizedText(v)));
  // When the cited page is gone (a filtered contact broker) a structured profile
  // record that literally contains every field can stand as the citation.
  const profiles=[...docs.values()].filter(s=>isStructuredProfessionalRecord(s)||["linkedin_manual","profile_export","linkedin_connector"].includes(s.type));
  const match=(url:string,fields:string[])=> {
    const cited=safeUrl(url)?(byUrl.get(canonicalSourceUrl(url))??[]).find(s=>literalIn(s,fields)):undefined;
    return cited??profiles.find(s=>literalIn(s,fields));
  };
  const period=(s:SourceDocument,years:string)=>{
    const norm=(v:string)=>normalizedText(v).replace(/[–—]/g,"-").replace(/\s*-\s*/g,"-");
    const year=hasReportValue(years)&&norm(s.text).includes(norm(years))?periodYear(years):null;
    return {year,dateLabel:year===null?undefined:"Recorded period: "+years};
  };
  for(const [i,r] of (verified.dossier?.career??[]).entries()){
    const s=match(r.sourceUrl,[r.title,r.organization]);if(!s)continue;
    const d=period(s,r.years);
    add({id:"career:"+i,layer:"history",title:r.title,detail:r.title+" at "+r.organization+(d.dateLabel?" · "+r.years:""),...fromSource(s),...d,terms:[r.title,r.organization]});
  }
  for(const [i,r] of (verified.dossier?.education??[]).entries()){
    const s=match(r.sourceUrl,[r.school]);if(!s)continue;
    const detail=hasReportValue(r.detail)&&normalizedText(s.text).includes(normalizedText(r.detail))?r.detail:"";
    const d=period(s,r.years);
    add({id:"education:"+i,layer:"history",title:r.school,detail:[r.school,detail,d.dateLabel?r.years:""].filter(Boolean).join(" · "),...fromSource(s),...d,terms:[r.school,detail]});
  }
  // Re-read all eligible saved profile captures, not just URL-less manual profiles.
  // Keep exact source IDs so stale/missing dossier URLs cannot discard real records.
  const norm = normalizedText;
  const sameRecord = (layer:LayerId, title:string, detail:string, sourceKey?:string) =>
    records.some(r=>r.layer===layer && norm(r.title)===norm(title) && norm(r.detail)===norm(detail) && (!sourceKey||r.sourceKey===sourceKey));
  const safeBackground = (v:string) => !/@|https?:|[<>]|(?:\d[ ().-]*){10}|\b(?:phone|email|private|salary|diagnosis|religion|political|disability|marital|birth|married|children|gender)\b/i.test(v);
  const name = mp.subject.name.trim();
  const escapeRe = (v:string)=>v.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const named = name.split(/\s+/).length>=2 ? new RegExp("^"+escapeRe(name)+"\\s+","i") : null;
  for (const s of docs.values()) {
    if(s.id==="src_owner_observations")continue;
    const text=s.text.slice(0,180000);
    const raw=norm(text);
    const literal=(v:string)=>hasReportValue(v)&&raw.includes(norm(v));
    const validProfile = isStructuredProfessionalRecord(s) ||
      ["linkedin_manual","profile_export","linkedin_connector"].includes(s.type);
    const affiliation=(title:string,org:string,years:string,id:string)=>{
      if(!literal(title)||!literal(org)||!safeBackground(title+" "+org))return;
      if(records.some(r=>r.layer==="affiliations"&&norm(r.title)===norm(org)))return;
      const d=period(s,years);
      add({id:"source-affiliation:"+s.id+":"+id,layer:"affiliations",title:org,detail:"Documented role: "+title+(d.dateLabel?" · "+years:""),...fromSource(s),...d,terms:[org,title]});
    };
    const history=(kind:"career"|"education",i:string,title:string,extra:string,years:string)=>{
      if(!literal(title)||(kind==="career"&&!literal(extra))||!safeBackground(title+" "+extra))return;
      const d=period(s,years);
      const detail=(kind==="career"?title+" at "+extra:[title,extra].filter(Boolean).join(" · "))+(d.dateLabel?" · "+years:"");
      if(!records.some(r=>r.layer==="history"&&norm(r.detail)===norm(detail)))add({id:kind+":saved:"+s.id+":"+i,layer:"history",title,detail,...fromSource(s),...d,terms:[title,extra]});
      if(kind==="career")affiliation(title,extra,years,i);
    };
    if(validProfile){
      const fields=resumeSections(text);
      fields.career.forEach((r,i)=>history("career",String(i),r.title,r.organization,r.years));
      fields.education.forEach((r,i)=>history("education",String(i),r.school,literal(r.detail)?r.detail:"",r.years));
      fields.businesses.forEach((r,i)=>affiliation(r.relationship,r.name,"","business:"+i));
    }
    // Recover explicit named biography statements and actual attributed decisions
    // independently of the generic execution evidence classifier.
    const passages=text.split(/\n+|(?<=[.!?])\s+(?=[A-Z“"])/).map(v=>v.trim()).filter(Boolean);
    const company=mp.subject.company.trim();
    const companyStart=company.length>=4?new RegExp("^"+escapeRe(company)+"\\s+","i"):null;
    for(const [i,q] of passages.entries()){
      if(q.length>900||!isSubstantivePassage(q)||isPageBoilerplate(q)||isNavigationRun(q)||inPublisherSection(text,q,name)||!safeBackground(q))continue;
      const subjectNamed=!!named?.test(q);
      const firstPerson=isAttributedSpeech(s,mp)&&/^(?:I|We|Our team)\s+/i.test(q)&&["linkedin_manual","linkedin_post","meeting_notes","meeting_transcript","profile_export"].includes(s.type);
      const subjectText=subjectNamed?q.replace(named!,""):firstPerson?q.replace(/^(?:I|We|Our team)\s+/i,""):"";
      if(subjectNamed){
        const job=/^(?:served|worked|was employed|is employed)\s+as\s+([^.;]{2,100}?)\s+at\s+([^.;]{2,120}?)(?:\s+from\s+((?:19|20)\d{2}(?:\s*[-–—]\s*(?:(?:19|20)\d{2}|Present))?))?[.!]?$/i.exec(subjectText);
        if(job)history("career","prose:"+i,job[1],job[2],job[3]||"");
        const edu=/^(?:graduated from|studied at|attended)\s+([^.;]{3,140}?)(?:\s+in\s+((?:19|20)\d{2}))?[.!]?$/i.exec(subjectText);
        if(edu)history("education","prose:"+i,edu[1],"",edu[2]||"");
        const member=/^(?:joined|founded|co-founded|became a member of)\s+([^.;]{3,140}?)(?:\s+in\s+((?:19|20)\d{2}))?[.!]?$/i.exec(subjectText);
        if(member){const verb=subjectText.slice(0,subjectText.indexOf(member[1])).trim();affiliation(verb,member[1],member[2]||"","prose:"+i);}
      }
      const decision=/^(?:decided|chose|selected|approved|rejected|prioritized|changed|replaced|adopted|cancelled|canceled|committed to)\b/i.test(subjectText);
      if(decision&&!/\b(?:if|might|could|would|unless)\b/i.test(q)&&!q.includes("?")&&!records.some(r=>r.layer==="decisions"&&norm(r.detail)===norm(q))){
        const link=contextualLink(q);
        add({id:"source-decision:"+s.id+":"+i,layer:"decisions",title:link?.kind==="stated reason"?"Recorded decision and reason":link?.kind==="stated purpose"?"Recorded decision and purpose":"Recorded decision",detail:q,...fromSource(s),year:null,terms:contextTerms(q)});
      }
      // Company statements are contextual records, never personal attributes.
      if(companyStart?.test(q)&&/^(?:provides|offers|manufactures|operates|specializes|serves|launched|acquired|expanded|announced|employs)\b/i.test(q.replace(companyStart,""))&&!sameRecord("business",company,q,documentKey(s))){
        add({id:"source-business:"+s.id+":"+i,layer:"business",title:company,detail:q,...fromSource(s),year:null,terms:contextTerms(q)});
      }
    }
  }
  for(const [i,r] of (verified.dossier?.businesses??[]).entries()){
    const s=match(r.sourceUrl,[r.name,r.relationship]);if(!s)continue;
    add({id:"affiliation:"+i,layer:"affiliations",title:r.name,detail:r.relationship+" · "+r.name,...fromSource(s),year:null,terms:[r.name,r.relationship]});
  }
  // Career affiliations are literal organizational links, not inferred social relationships.
  const affiliations=new Set(records.filter(r=>r.layer==="affiliations").map(r=>normalizedText(r.title)));
  for(const [i,r] of (verified.dossier?.career??[]).entries()){
    const s=match(r.sourceUrl,[r.title,r.organization]);if(!s||affiliations.has(normalizedText(r.organization)))continue;
    affiliations.add(normalizedText(r.organization));
    const d=period(s,r.years);
    add({id:"employer:"+i,layer:"affiliations",title:r.organization,detail:"Documented role: "+r.title+(d.dateLabel?" · "+r.years:""),...fromSource(s),...d,terms:[r.organization,r.title]});
  }
  const reportIds=new Set(mp.goldenReportIds??[]);
  for(const r of mp.attachedGoldenReports??[])if(!r.deletedAt)reportIds.add(r.id);
  for(const {report:r} of linkedReports){
    if(r.deletedAt||(!reportIds.has(r.id)&&!r.matchedMindprintIds?.includes(mp.id)))continue;
    const year=recordedYear(r.uploadedAt);
    add({id:"report:"+r.id,layer:"business",title:r.title||r.fileName,
      detail:bounded(r.executiveSummary,1000)||((r.findings?.length??0)+" recorded business findings. Open the linked report to inspect."),
      provenance:"linked business record",sourceName:r.fileName,year,dateLabel:year===null?undefined:"Report upload date: "+r.uploadedAt.slice(0,10),terms:[r.companyName??"",r.title]});
  }
  // Preserve each eligible saved capture, including ones that yielded no professional record.
  // A source-only node represents stored material, not a verified finding.
  const referenced=new Map<string,SceneRecord[]>();
  for(const r of records)if(r.sourceKey)referenced.set(r.sourceKey,[...(referenced.get(r.sourceKey)??[]),r]);
  for(const [key,s] of docsByKey){
    const linked=referenced.get(key)??[];
    add({id:"source:"+s.id,layer:"sources",title:s.name,detail:linked.length?linked.length+" linked professional record(s). Open an associated record to inspect its captured passage or documented field.":"No extracted professional record is linked to this source. Which passage in this document supports a professional claim about "+mp.subject.name+"?",...fromSource(s),...dateInfo(s),terms:[s.name]});
  }
  const review=buildReasoningReview(ctx,"evidence","",linkedReports.filter(x=>!x.report.deletedAt&&(reportIds.has(x.report.id)||x.report.matchedMindprintIds?.includes(mp.id))).length);
  for(const g of review.gaps)add({id:"gap:"+g.id,layer:"review",title:g.title,detail:g.detail+"\n\nReview question: "+g.question,provenance:"review prompt",sourceName:"Saved-record review",year:null,terms:[g.title]});
  for(const [i,c] of review.comparisons.entries())add({id:"comparison:"+i,layer:"review",title:c.field,detail:c.subject+"\n\n"+comparisonNote,provenance:"review prompt",sourceName:"Recorded-account comparison",year:null,terms:[c.subject,c.field],comparison:c.records.map(r=>({value:r.value,record:r.quote,sourceName:r.sourceName,url:safeUrl(r.url)}))});
  const years=records.flatMap(r=>r.year===null?[]:[r.year]);
  return {scope:mp.id,name:mp.subject.name,demo:mp.demo,records,minYear:years.reduce<number|null>((min,y)=>min===null?y:Math.min(min,y),null),maxYear:years.reduce<number|null>((max,y)=>max===null?y:Math.max(max,y),null)};
}

export function filterScene(scene:IntelligenceScene,filter:SceneFilter):SceneRecord[]{
  const words=clean(filter.query).toLowerCase().split(" ").filter(Boolean);
  return scene.records.filter(r=>{
    if(!filter.layers.includes(r.layer))return false;
    if(r.year===null&&!filter.includeUndated)return false;
    if(r.year!==null&&filter.through!==null&&r.year>filter.through)return false;
    const hay=(r.title+" "+r.detail+" "+r.sourceName+" "+r.terms.join(" ")).toLowerCase();
    return words.every(w=>hay.includes(w));
  });
}
export function relatedSceneRecords(scene:IntelligenceScene,record:SceneRecord){
  if(!record.sourceKey)return [];
  return scene.records.filter(r=>r.id!==record.id&&r.sourceKey===record.sourceKey);
}
export type SceneCommand =
  | {kind:"layer";layer:LayerId}
  | {kind:"year";year:number}
  | {kind:"query";query:string}
  | {kind:"overview"|"fit"|"timeline"|"meeting"|"conversation"|"selected-source"|"spatial"|"map"|"trace"|"clear-trace"|"unsupported"};
export function parseSceneCommand(raw:string):SceneCommand{
  const q=clean(raw).toLowerCase().slice(0,240);
  if(!q||resolveWorkspaceIntent(q).kind==="restricted"||personal.test(q))return {kind:"unsupported"};
  if(/^(?:3d|3d view|spatial|spatial view|show 3d|open spatial view)$/.test(q))return {kind:"spatial"};
  if(/^(?:2d|2d map|2d view|show 2d|open map)$/.test(q))return {kind:"map"};
  if(/^(?:trace source|trace exact source|show source path|follow source)$/.test(q))return {kind:"trace"};
  if(/^(?:clear trace|clear source trace)$/.test(q))return {kind:"clear-trace"};
  if(/^(?:reset|overview|show all|all layers|reset view)$/.test(q))return {kind:"overview"};
  if(/^(?:fit|fit view|center|centre|zoom to fit)$/.test(q))return {kind:"fit"};
  if(/\b(?:where did you find|source for this|show (?:the )?supporting source)\b/.test(q))return {kind:"selected-source"};
  if(/\b(?:prepare|prep)\b.*\bmeeting\b/.test(q)||q==="meeting brief")return {kind:"meeting"};
  if(/^(?:open |start )?(?:chat|conversation|talk with (?:them|this person))$/.test(q))return {kind:"conversation"};
  const year=/^(?:through|as of|year|show records through)\s+((?:19|20)\d{2})$/.exec(q);
  if(year)return {kind:"year",year:Number(year[1])};
  if(/\b(?:timeline|play timeline|history playback)\b/.test(q))return {kind:"timeline"};
  const search=/^(?:find|search(?: for)?|filter(?: by)?)\s+(.+)$/.exec(q);
  if(search)return {kind:"query",query:search[1]};
  const rules:[LayerId,RegExp][]=[
    ["review",/\b(?:gaps?|missing|contradict\w*|investigation|review)\b/],
    ["sources",/\b(?:sources?|evidence|citations?|documents?)\b/],
    ["history",/\b(?:career|history|education|jobs?|employment)\b/],
    ["communication",/\b(?:communication|statements?|interviews?)\b/],
    ["decisions",/\b(?:decisions?|reasons?|why|purposes?)\b/],
    ["work",/\b(?:projects?|execution|responsibilities|work)\b/],
    ["affiliations",/\b(?:affiliations?|connections?|organizations?|employers?)\b/],
    ["business",/\b(?:business|golden reports?|company reports?)\b/],
  ];
  if(/^(?:show|open|highlight|focus|display|view|what information is missing|why)\b/.test(q)||rules.some(([id])=>q===id)){
    const match=rules.find(([,pattern])=>pattern.test(q));
    if(match)return {kind:"layer",layer:match[0]};
  }
  return {kind:"unsupported"};
}
export type SavedSceneView = Pick<SceneFilter,"layers"|"focus"|"through"|"includeUndated">;
export function validateSavedView(value:unknown):SavedSceneView|null{
  if(!value||typeof value!=="object")return null;
  const v=value as Partial<SavedSceneView>;
  if(!Array.isArray(v.layers)||!v.layers.every(l=>ALL_LAYERS.includes(l))||typeof v.includeUndated!=="boolean")return null;
  const layers=[...new Set(v.layers)];
  return {layers,focus:v.focus&&layers.includes(v.focus)?v.focus:null,through:typeof v.through==="number"&&Number.isInteger(v.through)&&v.through>=1900&&v.through<=2099?v.through:null,includeUndated:v.includeUndated};
}


export const SCENE_PAGE_SIZE=8;
export type SceneNode = {
  id:string; kind:"layer"|"record"; layer:LayerId; recordId?:string;
  x:number;y:number; width:number;height:number; title:string; subtitle:string;color:string;
};
export function layerRecords(records:readonly SceneRecord[],layer:LayerId){
  return records.filter(r=>r.layer===layer).sort((a,b)=>(b.year??0)-(a.year??0)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}
/** Fixed positions instead of a force simulation. Zoom and selection do not
 * cause the scene to jump. Each page has at most eight interactive cards. */
export function layoutScene(records:readonly SceneRecord[],filter:SceneFilter,page:number,width:number,height:number){
  const w=Math.max(280,width),h=Math.max(300,height);
  const marginX=Math.max(54,Math.min(110,w/6));
  const topY=Math.max(76,Math.min(105,h/5));
  const bottomY=h-Math.max(58,Math.min(86,h/6));
  const positions=[
    [marginX,topY],[w/2,topY],[w-marginX,topY],[w-marginX,h/2],
    [w-marginX,bottomY],[w/2,bottomY],[marginX,bottomY],[marginX,h/2],
  ];
  const cardW=Math.min(180,Math.floor(w/3)-12), cardH=w<500?54:64;
  const focus=filter.focus && filter.layers.includes(filter.focus)?filter.focus:null;
  const list=focus?layerRecords(records,focus):[];
  const pageCount=Math.max(1,Math.ceil(list.length/SCENE_PAGE_SIZE));
  const safePage=Math.max(0,Math.min(Math.trunc(page)||0,pageCount-1));
  const nodes:SceneNode[]=[];
  if(focus){
    const layer=LAYERS.find(l=>l.id===focus)!;
    list.slice(safePage*SCENE_PAGE_SIZE,(safePage+1)*SCENE_PAGE_SIZE).forEach((record,i)=>{
      nodes.push({id:record.id,kind:"record",layer:focus,recordId:record.id,x:positions[i][0],y:positions[i][1],width:cardW,height:cardH,title:record.title,subtitle:record.year===null?(record.provenance==="review prompt"?"Review prompt":"Source context"):String(record.year),color:layer.color});
    });
  }else{
    LAYERS.forEach((layer,i)=>{
      if(!filter.layers.includes(layer.id))return;
      const count=records.filter(r=>r.layer===layer.id).length;
      if(!count)return;
      nodes.push({id:"layer:"+layer.id,kind:"layer",layer:layer.id,x:positions[i][0],y:positions[i][1],width:cardW,height:cardH,title:w<500?layer.short:layer.label,subtitle:count+" record"+(count===1?"":"s"),color:layer.color});
    });
  }
  return {nodes,root:{x:w/2,y:h/2,r:Math.min(w<500?42:65,w/8,Math.max(30,h/2-topY-cardH/2-8),Math.max(30,bottomY-h/2-cardH/2-8))},page:safePage,pageCount,focusedCount:list.length,focus};
}
