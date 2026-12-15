import type { Mindprint } from "./types";
import { eligibleEvidence, isAttributedSpeech, isSubstantivePassage, isIdentityBoundSource, isStructuredProfessionalRecord, normalizedText } from "./facts-only";
import { withRecoveredEvidence, splitSentences } from "./extract";
import { sensitiveTopics } from "./trail-notes";

/** Formula terms are observations of professional language, not biological or clinical measurements.
 * A plus joins supported themes; it does not assert a causal sequence, ability, or percentage. */
export const FORMULA_TERMS = [
  { code:"EV", label:"Evidence & verification", description:"References checking evidence, facts or measurements before reaching a conclusion.", rule:/\b(?:evidence before opinion|ground truth|question assumptions|verify|verified|check (?:the )?(?:facts|records|data)|actual workflow|prove it|test(?:ed|ing)? (?:the )?(?:idea|assumption|solution)|validate)\b/i, next:"Which evidence would change the conclusion?" },
  { code:"PR", label:"Pattern recognition", description:"Explicitly discusses identifying recurring patterns or relationships.", rule:/\b(?:look for patterns|identify patterns|recognize patterns|pattern recognition|recurring patterns?|study (?:the|those) connections|connect(?:ing)? the dots)\b/i, next:"Which examples show the same pattern, and which do not?" },
  { code:"RC", label:"Root cause", description:"Discusses tracing a problem to its source rather than only addressing symptoms.", rule:/\b(?:root cause|why (?:it|things|the process) (?:breaks?|fail(?:s)?)|follow the handoffs|understand(?:ing)? why|rather than (?:the )?symptoms|where things break)\b/i, next:"What alternative explanation could account for the issue?" },
  { code:"SA", label:"Systems architecture", description:"Describes connections, dependencies or the design of integrated systems.", rule:/\b(?:connected system|one system|affect each other|systems? thinking|system architecture|systems? integration|build the structure|interconnected|dependencies|systems? (?:are not|aren.t) working as one|processes, and systems)\b/i, next:"Which dependencies have been documented?" },
  { code:"PE", label:"People & usability", description:"Names the people who do the work and the practical usability of a solution.", rule:/\b(?:people before platforms|people carrying out the work|customer trust|can.t trust it or use it|user needs|team adoption|customer experience|listen to (?:people|customers|the team))\b/i, next:"How would the people affected verify that the solution works for them?" },
  { code:"OP", label:"Options & trade-offs", description:"States alternatives or contrasts different approaches.", rule:/\b(?:instead of|rather than|trade[- ]offs?|alternatives?|compared (?:with|to)|weigh(?:ed|ing)?|versus)\b/i, next:"What competing option was considered, and why was it rejected?" },
  { code:"AC", label:"Action & responsibility", description:"Discusses specific next actions, ownership or responsibility.", rule:/\b(?:clearer ownership|responsibilities clear|being accountable|accountable when|next step|action items?|decided to|will (?:build|test|review|check|measure)|responsible for)\b/i, next:"Who owns the next action, and what would completion look like?" },
  { code:"OM", label:"Outcome measurement", description:"Discusses measurable improvements or concrete results.", rule:/\b(?:measurable (?:improvement|results?|outcomes?)|measure the difference|demonstrate the result|outcomes you can verify|results? (?:you can|we can) (?:verify|measure)|measure (?:the|our) (?:impact|results?)|metrics to (?:track|measure))\b/i, next:"What baseline and subsequent result can be checked?" },
  { code:"IT", label:"Iteration & learning", description:"Discusses testing before expansion or refining a solution using feedback.", rule:/\b(?:prove it before scaling|test before scaling|pilot before|use what.s already there, improve it|refine (?:the|our) (?:process|solution)|learn(?:ed|ing) from (?:the )?(?:results?|feedback|mistakes)|continuous improvement)\b/i, next:"What did the test reveal, and what was changed afterward?" },
  { code:"RS", label:"Stated reasoning", description:"Gives a reason for a stated choice or approach.", rule:/\b(?:because|in order to|so that|the reason (?:is|was))\b/i, next:"What evidence supports the stated reason?" },
  { code:"QU", label:"Open questions", description:"Names an uncertainty or a question that still needs investigation.", rule:/\b(?:not sure|uncertain|hypothesis|what if|need to find out|still unknown)\b/i, next:"What is the smallest useful check to resolve the uncertainty?" },
] as const;

export type FormulaTermCode = typeof FORMULA_TERMS[number]["code"];
export type FormulaProof = {id:string;sourceId:string;sourceName:string;url?:string;basis:string;captureDate:string;passage:string};
export type FormulaTerm = {code:FormulaTermCode;label:string;description:string;next:string;proof:FormulaProof[]};
export type BrainSignature = {version:1;key:string;formula:string;code:string;terms:FormulaTerm[];updatedAt:string;scope:"documented professional language";sourceCount:number;passageCount:number};
const CONTACT=/(?:[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?\d[ ().-]*){10,}|\b(?:home address|private key|password|social security|ssn|bank account|sexual orientation|political affiliation|political party|race|ethnicity|union membership|iq score|\d+\s+iq|neurodivergent|infj|personality diagnosis)\b)/i;
export const safeBrainText=(value:string)=>!!value.trim()&&!CONTACT.test(value)&&!sensitiveTopics({event:value}).length;
export function safeBrainUrl(value?:string){
  try{if(!value)return undefined;const url=new URL(value);if(!["http:","https:"].includes(url.protocol)||url.username||url.password||/\/(?:shared-intel|brief|reset-password)\//i.test(url.pathname))return undefined;url.search="";url.hash="";return url.href;}catch{return undefined;}
}
export function brainKey(id:string){
  let a=2166136261,b=0x9e3779b9;
  for(const c of id){a=Math.imul(a^c.charCodeAt(0),16777619);b=Math.imul(b^c.charCodeAt(0),2246822519);}
  return (a>>>0).toString(16).padStart(8,"0")+(b>>>0).toString(16).padStart(8,"0");
}
const allowed=(s:Mindprint["sources"][number])=>!s.addedAfterMeeting&&s.id!=="src_owner_observations"&&!["meeting_notes","meeting_transcript"].includes(s.type)&&s.observationType!=="inferred";
export function brainProfessionalProfile(mp:Mindprint,publicOnly=false,approvedSelfWriting=false):Mindprint{
  const sources=(mp.sources??[]).filter(s=>allowed(s)&&(!publicOnly||(s.observationType==="observed"&&!!safeBrainUrl(s.url))||(approvedSelfWriting&&s.observationType==="user_provided"&&s.type==="linkedin_manual"))&&isIdentityBoundSource(s,mp));
  const ids=new Set(sources.map(s=>s.id));
  // Explicit projection; do not reuse owner-only fields, AI memories or a dossier's inferred psychology.
  const clean=(v:string|undefined)=>v&&safeBrainText(v)?v:"";
  return {
    id:mp.id,subject:{name:clean(mp.subject.name),role:clean(mp.subject.role),company:clean(mp.subject.company),headline:clean(mp.subject.headline),linkedinUrl:safeBrainUrl(mp.subject.linkedinUrl)},
    goal:"Understand",depth:"Full Intelligence",sources,evidence:(mp.evidence??[]).filter(e=>ids.has(e.sourceId)&&safeBrainText(e.rawExcerpt)),
    createdAt:mp.createdAt,updatedAt:mp.updatedAt,demo:mp.demo,favorite:false,pinned:false,tags:[],stakeholderRole:"Unassigned",snapshots:[],crmStatus:"not_synced"
  };
}
export function buildBrainSignature(mp:Mindprint):BrainSignature{
  const profile=brainProfessionalProfile(mp);
  const sourceById=new Map(profile.sources.map(s=>[s.id,s]));
  // Reuse literal evidence recovery, then break composite excerpts into individual sentences.
  // First-person statements and clearly stated professional principles only.
  const proofs:FormulaProof[]=[];
  const seen=new Set<string>();
  const evidence=eligibleEvidence(profile,withRecoveredEvidence(profile).evidence);
  const candidates=evidence.map(e=>({sourceId:e.sourceId,rawExcerpt:e.rawExcerpt}));
  // A literal statement may not trigger an existing general-purpose evidence
  // category. Inspect attributable source text as well, without using AI labels.
  for(const src of profile.sources){
    const named=normalizedText(src.name).includes(normalizedText(profile.subject.name))&&!!profile.subject.name;
    if(isAttributedSpeech(src,profile)||named&&["website","company_bio","podcast_transcript","video_transcript"].includes(src.type)){
      for(const sentence of splitSentences(src.text.slice(0,120000)))candidates.push({sourceId:src.id,rawExcerpt:sentence});
    }
  }
  for(const e of candidates){
    const src=sourceById.get(e.sourceId);
    if(!src||isStructuredProfessionalRecord(src))continue;
    const named=!!profile.subject.name&&normalizedText(src.name).includes(normalizedText(profile.subject.name));
    if(!isAttributedSpeech(src,profile)&&!(named&&["website","company_bio","podcast_transcript","video_transcript"].includes(src.type)))continue;
    for(const raw of splitSentences(e.rawExcerpt)){
      const passage=raw.replace(/\s+/g," ").trim();
      const key=normalizedText(passage).replace(/[^\p{L}\p{N}]+/gu," ").trim();
      if(!key||seen.has(key)||passage.length<22||passage.length>500||!isSubstantivePassage(passage)||!safeBrainText(passage)||!normalizedText(src.text).includes(normalizedText(passage)))continue;
      if(!/\b(?:I|I.m|I.ve|I.d|my|we|we.re|we.ve|our)\b/i.test(passage)&&!/^(?:evidence before opinion|people before platforms|prove it before scaling|use what.s already there|show me the actual workflow|question assumptions)\b/i.test(passage))continue;
      if(!FORMULA_TERMS.some(t=>t.rule.test(passage)))continue;
      seen.add(key);
      proofs.push({id:"P"+(proofs.length+1),sourceId:src.id,sourceName:src.name,url:safeBrainUrl(src.url),basis:src.observationType,captureDate:src.date,passage});
    }
  }
  const terms:FormulaTerm[]=FORMULA_TERMS.flatMap(t=>{
    const proof=proofs.filter(p=>t.rule.test(p.passage));
    return proof.length?[{code:t.code,label:t.label,description:t.description,next:t.next,proof}]:[];
  });
  const key=brainKey(mp.id),formula=terms.length?terms.map(t=>t.code).join("+"):"UN";
  return {version:1,key,formula,code:"HIF1["+formula+"]:"+key,terms,updatedAt:mp.updatedAt||"",scope:"documented professional language",sourceCount:new Set(proofs.map(p=>p.sourceId)).size,passageCount:proofs.length};
}
const pattern=/^HIF1\[([A-Z]{2}(?:\+[A-Z]{2}){0,10})\]:([a-fA-F0-9]{16})(?:~([A-Za-z0-9_-]{2,220}\.[A-Za-z0-9_-]{43}))?$/i;
export function parseBrainCode(input:string){
  const match=pattern.exec(input.trim());
  if(!match)return null;
  const terms=match[1].toUpperCase().split("+");
  if(new Set(terms).size!==terms.length||terms.some(t=>t!=="UN"&&!FORMULA_TERMS.some(x=>x.code===t))||terms.includes("UN")&&terms.length>1)return null;
  return {key:match[2].toLowerCase(),formula:terms.join("+"),token:match[3]};
}
export function matchBrainProfile(profiles:readonly Mindprint[],key:string){
  const matches=profiles.filter(p=>!p.demo&&brainKey(p.id)===key);
  return matches.length===1?matches[0]:undefined;
}
