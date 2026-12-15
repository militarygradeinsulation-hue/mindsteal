import type { Mindprint } from "./types";
import { brainProfessionalProfile, buildBrainSignature, safeBrainText, safeBrainUrl } from "./brain-code";
import { buildIModel } from "./i-model";
import { normalizedText } from "./facts-only";

/** Only explicitly projected professional context leaves the vault through this endpoint.
 * Raw capture bodies, private notes, third-party conversations, scores, sensitive categories,
 * internal IDs, and generated psychological profiles are not part of the lookup response. */
export function buildBrainCodeReport(mp:Mindprint,shared=false,approvedSelfWriting=false){
  const profile=brainProfessionalProfile(mp,shared,approvedSelfWriting);
  const signature=buildBrainSignature(profile);
  const {data}=buildIModel(profile,{}, {self:false,privateContext:false,archive:false});
  const valid=(s:unknown):s is string=>typeof s==="string"&&safeBrainText(s);
  const safe=(s:unknown)=>valid(s)?s:undefined;
  const unique=new Set<string>();
  const sources=data.sources.flatMap(s=>valid(s.name)?[{ref:s.ref,name:s.name,type:s.type,basis:s.basis,captureDate:s.captureDate,url:safeBrainUrl(s.url)}]:[]);
  const sourceRefs=new Set(sources.map(s=>s.ref));
  const evidence=data.evidence.flatMap(e=>{
    const key=normalizedText(e.passage).replace(/[^\p{L}\p{N}]+/gu," ").trim();
    if(!key||unique.has(key)||!sourceRefs.has(e.source)||!valid(e.passage))return [];
    unique.add(key);
    return [{id:e.id,source:e.source,category:e.category,passage:e.passage}];
  });
  const evidenceIds=new Set(evidence.map(e=>e.id));
  const timeline=data.lifeTrail.filter(m=>m.origin==="Profile"&&valid(m.title)&&valid(m.event)).map(m=>({
    id:m.id,kind:m.kind,title:m.title,event:m.event,eventDate:m.eventDate,sourceLinkedYear:m.sourceLinkedYear,
    period:safe(m.period),source:safe(m.source),url:safeBrainUrl(m.url),
    dateReview:m.dateReview&&valid(m.dateReview.reason)?{status:m.dateReview.status,reason:m.dateReview.reason,anchors:m.dateReview.anchors.filter(a=>valid(a.quote)&&valid(a.source)).map(a=>({year:a.year,source:a.source,quote:a.quote,url:safeBrainUrl(a.url)}))}:undefined,
    statedReason:safe(m.statedReason),context:safe(m.context),alternatives:safe(m.alternatives),outcome:safe(m.outcome)
  }));
  // Only the signed-in vault may see source-linked analytical hypotheses. Shared
  // views instead describe literal stated reasoning and professional history.
  const hypotheses=shared?[]:data.hypotheses.flatMap(h=>{
    if(!valid(h.interpretation)||!Array.isArray(h.supporting))return [];
    const supporting=h.supporting.filter((x):x is string=>typeof x==="string"&&evidenceIds.has(x));
    const contrary=h.contrary.filter((x):x is string=>typeof x==="string"&&evidenceIds.has(x));
    if(!supporting.length||supporting.length!==h.supporting.length||contrary.length!==h.contrary.length)return [];
    return [{lens:h.lens,interpretation:h.interpretation,supporting,contrary}];
  });
  // Do not return the proof's internal source IDs; resolve them to display references.
  const refById=new Map(profile.sources.map((s,i)=>[s.id,"S"+(i+1)]));
  const terms=signature.terms.map(t=>({code:t.code,label:t.label,description:t.description,next:t.next,proof:t.proof.filter(p=>valid(p.sourceName)&&valid(p.passage)&&sourceRefs.has(refById.get(p.sourceId))).map(p=>({id:p.id,source:refById.get(p.sourceId),sourceName:p.sourceName,url:p.url,basis:p.basis,captureDate:p.captureDate,passage:p.passage}))})).filter(t=>t.proof.length);
  const formula=terms.length?terms.map(t=>t.code).join("+"):"UN";
  return {
    identity:{name:safe(data.identity.name)||"Profile",role:safe(data.identity.role),company:safe(data.identity.company),headline:safe(data.identity.headline),profile:safeBrainUrl(data.identity.profile)},
    signature:{key:signature.key,formula,code:"HIF1["+formula+"]:"+signature.key,updatedAt:signature.updatedAt,terms,sourceCount:new Set(terms.flatMap(t=>t.proof.map(p=>p.source))).size,passageCount:new Set(terms.flatMap(t=>t.proof.map(p=>p.id))).size},
    timeline,evidence,hypotheses,sources,summary:!shared&&valid(data.professionalSummary)?data.professionalSummary:undefined,
    shared,scope:shared?"Permissioned professional source material":"Professional source material in your authenticated workspace",
    limitation:"This is a model of documented professional statements and practices, not a neurological scan, psychological diagnosis, or prediction of private thoughts. A missing term means it was not established in this material. A capture date is not an event date."
  };
}
export type BrainCodeReport=ReturnType<typeof buildBrainCodeReport>;
