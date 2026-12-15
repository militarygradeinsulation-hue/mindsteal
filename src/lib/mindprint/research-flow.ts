import { zonesFor, type ZoneId } from "./brain-zones";
import type { Mindprint } from "./types";
import { eligibleEvidence, isIdentityBoundSource, hasReportValue } from "./facts-only";
import { withRecoveredEvidence } from "./extract";

export type ResearchPhase = "searching" | "review" | "limited" | "extracting" | "saving" | "saved";
export type FlowMetric = {label:string; value:number};
/** zones: functional brain zones this capture's records light, strongest first. */
export type FlowSource = {label:string; url?:string; sourceKey?:string; zones?:ZoneId[]};
type Stats = {discovered:number; attributed:number; forReview:number; queries:number; autoAdded?:number; excluded?:number; retrieved?:number};
export type ResearchFlow = {
  phase:ResearchPhase; name:string; role?:string; company?:string; metrics:FlowMetric[];
  sources:FlowSource[]; status:string; mapped:boolean; completed:number;
};
const metric = (label:string,value:unknown):FlowMetric[] =>
  typeof value==="number" && Number.isFinite(value) && value>=0 ? [{label,value:Math.floor(value)}] : [];
const identity = (name:string,role?:string,company?:string) => ({
  name:hasReportValue(name)?name:"Professional profile",
  role:hasReportValue(role)?role:undefined,company:hasReportValue(company)?company:undefined,
});
export function intakeFlow(input:{name:string;role?:string;company?:string;phase:ResearchPhase;stats?:Stats;ready?:number;extracted?:number;sources?:FlowSource[]}):ResearchFlow{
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
  return {...identity(input.name,input.role,input.company),phase,metrics,sources:phase==="searching"?[]:input.sources??[],status:status[phase],mapped:false,completed:phase==="searching"?0:received?1:phase==="extracting"?2:phase==="saving"?3:4};
}
function sourceZones(records:readonly {rawExcerpt:string;category:string}[]):ZoneId[]{
  const count=new Map<ZoneId,number>();
  for(const r of records)for(const h of zonesFor(r.rawExcerpt,r.category))count.set(h.id,(count.get(h.id)??0)+1);
  const ranked=[...count].sort((a,b)=>b[1]-a[1]).map(([id])=>id).filter(id=>id!=="observe");
  return ranked.length?ranked.slice(0,3):["observe"];
}
export function savedResearchFlow(mp:Mindprint):ResearchFlow{
  const sources=mp.sources.filter(s=>isIdentityBoundSource(s,mp));
  const records=eligibleEvidence(mp,withRecoveredEvidence(mp).evidence);
  const types=new Set(sources.map(s=>s.type));
  return {...identity(mp.subject.name,mp.subject.role,mp.subject.company),phase:"saved",completed:4,
    status:records.length?"Saved source material and traceable passages feed the existing evidence network.":"Saved profile. Add attributable professional text to populate its evidence network.",
    metrics:[...metric("Saved text sources",sources.length),...metric("Source types",types.size),...metric("Traceable passages",records.length)],
    sources:sources.map(s=>({label:s.name,url:s.url,sourceKey:"saved:"+s.id,zones:sourceZones(records.filter(r=>r.sourceId===s.id))})),mapped:records.length>0};
}
