import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";
import { eligibleEvidence, isIdentityBoundSource, hasReportValue, normalizedText, isSubstantivePassage, canonicalSourceUrl } from "./facts-only";
import { withRecoveredEvidence } from "./extract";
import { isResearchSearchPreview } from "./research-source-provenance";

export type ResearchPhase = "searching" | "review" | "limited" | "extracting" | "saving" | "saved";
export type FlowMetric = {label:string; value:number};
export type FlowSource = {label:string; url?:string; sourceKey?:string};
export type FlowConnection = {from:string;to:string;signals:string[]};
export const isActiveResearchPhase = (phase:ResearchPhase) => phase==="searching"||phase==="extracting"||phase==="saving";

/** Preview relationships between distinct captured documents that contain the same
 * extracted signal. These are shared topics, never verified causal or personal claims. */
export function sourceFieldConnections(sources:readonly SourceDocument[], evidence:readonly EvidenceRecord[]):FlowConnection[]{
  const shown = new Map(sources.slice(0,23).filter(s=>!isResearchSearchPreview(s)).map(s=>[s.id,s]));
  const textById=new Map([...shown.values()].map(s=>[s.id,normalizedText(s.text)]));
  const grouped = new Map<string,Map<string,Set<string>>>();
  for(const e of evidence){
    const src=shown.get(e.sourceId);
    if(!src||e.observationType==="inferred"||src.observationType==="inferred"||!isSubstantivePassage(e.rawExcerpt))continue;
    const quote=normalizedText(e.rawExcerpt);
    if(!textById.get(src.id)?.includes(quote))continue;
    for(const signal of e.signals){
      if(!signal||signal==="fact.professional")continue;
      const bySource=grouped.get(signal)??new Map<string,Set<string>>();
      const quotes=bySource.get(src.id)??new Set<string>();quotes.add(quote);bySource.set(src.id,quotes);grouped.set(signal,bySource);
    }
  }
  const links=new Map<string,FlowConnection>();
  for(const [signal,bySource] of grouped){
    const ids=[...bySource.keys()].sort();
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
      const a=shown.get(ids[i])!,b=shown.get(ids[j])!;
      if(a.url&&b.url&&canonicalSourceUrl(a.url)===canonicalSourceUrl(b.url))continue;
      const left=bySource.get(a.id)!,right=bySource.get(b.id)!;
      if(left.size===1&&right.size===1&&left.values().next().value===right.values().next().value)continue;
      const key=JSON.stringify([a.id,b.id]);
      const link=links.get(key)??{from:"intake:"+a.id,to:"intake:"+b.id,signals:[]};
      link.signals.push(signal);links.set(key,link);
    }
  }
  return [...links.values()].sort((a,b)=>b.signals.length-a.signals.length||a.from.localeCompare(b.from)||a.to.localeCompare(b.to)).slice(0,18);
}
type Stats = {discovered:number; attributed:number; forReview:number; queries:number; autoAdded?:number; excluded?:number; retrieved?:number};
export type ResearchFlow = {
  phase:ResearchPhase; name:string; role?:string; company?:string; metrics:FlowMetric[];
  sources:FlowSource[]; connections?:FlowConnection[]; status:string; mapped:boolean; completed:number;
};
const metric = (label:string,value:unknown):FlowMetric[] =>
  typeof value==="number" && Number.isFinite(value) && value>=0 ? [{label,value:Math.floor(value)}] : [];
const identity = (name:string,role?:string,company?:string) => ({
  name:hasReportValue(name)?name:"Professional profile",
  role:hasReportValue(role)?role:undefined,company:hasReportValue(company)?company:undefined,
});
export function intakeFlow(input:{name:string;role?:string;company?:string;phase:ResearchPhase;stats?:Stats;ready?:number;extracted?:number;sources?:FlowSource[];connections?:FlowConnection[]}):ResearchFlow{
  const {phase,stats,ready,extracted}=input;
  // The server returns a single research result. Never fabricate intermediate
  // request counts, identity scores, or successful provider calls while waiting.
  const received=phase==="review"||phase==="limited";
  const metrics=phase==="searching"?[]:received?[
    ...metric("Search requests",stats?.queries),
    ...metric("Candidates discovered",stats?.discovered),
    ...metric("Retrieved pages",stats?.retrieved),
    ...metric("Auto-attached",stats?.autoAdded??stats?.attributed),
    ...metric("Awaiting review",stats?.forReview),
    ...metric("Excluded",stats?.excluded),
    ...metric("Ready text inputs",ready),
  ]:[...metric("Text documents",ready),...metric("Extracted signals (before review)",extracted)];
  const status:Record<ResearchPhase,string>={
    searching:"Research request active. Verified counts appear when the service returns.",
    review:"Research returned. Inspect matched documents and resolve uncertain candidates before saving.",
    limited:"Research returned incomplete or unavailable material. Uncertain records are not added automatically.",
    extracting:"Preparing the submitted professional documents and extracting signals.",
    saving:"Waiting for the cloud to confirm the saved Mindprint.",
    saved:"Saved professional evidence is available.",
  };
  return {...identity(input.name,input.role,input.company),phase,metrics,sources:phase==="searching"?[]:input.sources??[],connections:phase==="saving"?input.connections??[]:[],status:status[phase],mapped:false,completed:phase==="searching"?0:received?1:phase==="extracting"?2:phase==="saving"?3:4};
}
export function savedResearchFlow(mp:Mindprint):ResearchFlow{
  const sources=mp.sources.filter(s=>isIdentityBoundSource(s,mp));
  const records=eligibleEvidence(mp,withRecoveredEvidence(mp).evidence);
  const types=new Set(sources.map(s=>s.type));
  return {...identity(mp.subject.name,mp.subject.role,mp.subject.company),phase:"saved",completed:4,
    status:records.length?"Saved source material and traceable passages feed the existing evidence network.":"Saved profile. Add attributable professional text to populate its evidence network.",
    metrics:[...metric("Saved text sources",sources.length),...metric("Source types",types.size),...metric("Traceable passages",records.length)],
    sources:sources.map(s=>({label:s.name,url:s.url,sourceKey:"saved:"+s.id})),mapped:records.length>0};
}
