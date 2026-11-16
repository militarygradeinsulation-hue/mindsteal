import type { AppState, Mindprint } from "./types";
import type { Model } from "./model";
import { buildOrganizationalIntelligence } from "./organizational-intelligence";
import { buildSellToThem } from "./sell-to-them";
import { isResearchSearchPreview } from "./research-source-provenance";

export type EvidenceGrade = "observed" | "corroborated" | "hypothesis" | "not_assessed";
export type IntelligenceDimension = {
  id: string; title: string; domain: "human" | "organization" | "commercial" | "relationship";
  grade: EvidenceGrade; evidenceCount: number; independentSources: number;
  evidence: { id: string; quote: string; source: string; url?: string }[];
  interpretation: string; verify: string; application: string;
};
export type ExecutiveDecisionIntelligence = {
  personId: string; generatedAt: string; dimensions: IntelligenceDimension[];
  qualification: { category: string; grade: EvidenceGrade; finding: string; verify: string }[];
  economicValue: { potential: string; attributable: string; realizable: string };
  engagement: { opening: string; offer: string; riskTransfer: string; liveReview: string; boundaries: string[] };
  constraints: string[];
};

const defs: { id: string; title: string; domain: IntelligenceDimension["domain"]; pattern: RegExp; interpretation: string; verify: string; application: string }[] = [
  { id:"communication", title:"Communication",domain:"human",pattern:/communicat|present|write|speak|listen|brief|explain|message/i,interpretation:"Published material contains communication signals; channel preference is not established.",verify:"Compare at least two first-person examples and ask about preferred format.",application:"Match observed detail level and confirm preferred channel." },
  { id:"thinking",title:"Thinking",domain:"human",pattern:/analy|research|system|strateg|framework|problem.solv|reason/i,interpretation:"Material references reasoning or systems concepts, not private cognitive traits.",verify:"Review actual reasoning samples with attributable authorship.",application:"Present a clearly bounded hypothesis with a testable mechanism." },
  { id:"decisions",title:"Decisions",domain:"human",pattern:/decision|choose|prioriti|trade.off|evaluat|approve|mandate/i,interpretation:"Decision-related language appears; actual decision rules remain unverified.",verify:"Identify a dated decision, options, constraints and its owner.",application:"Frame the specific decision and competing options." },
  { id:"trust",title:"Trust",domain:"human",pattern:/trust|proof|evidence|credib|reliab|refer|transparen/i,interpretation:"Credibility language appears; personal trust triggers cannot be inferred.",verify:"Ask which proof and risk protections the person needs.",application:"Lead with verifiable sources and clear responsibility boundaries." },
  { id:"priorities",title:"Priorities",domain:"human",pattern:/priority|focus|goal|objective|mission|growth|quality|customer/i,interpretation:"Stated priorities appear; their current rank is unknown.",verify:"Check dates, actual budget decisions and recent initiatives.",application:"Tie the discussion to a current stated priority only when verified." },
  { id:"leadership",title:"Leadership",domain:"human",pattern:/leader|team|delegat|accountab|coach|manage|executive/i,interpretation:"Leadership references appear; team behavior is not established.",verify:"Check role scope, responsibilities and independent team evidence.",application:"Explain ownership, escalation and stakeholder participation." },
  { id:"risk",title:"Executive risk",domain:"commercial",pattern:/risk|board|compliance|safety|reputat|audit|failure|liabilit/i,interpretation:"Risk topics appear; personal or political risk appetite remains unknown.",verify:"Separate personal, political, strategic and operational exposure through authorized discovery.",application:"Show who bears each decision risk and how it can be bounded." },
  { id:"loss",title:"Operational loss exposure",domain:"commercial",pattern:/delay|waste|leak|churn|rework|missed|downtime|bottleneck|cost/i,interpretation:"Potential loss language appears, but no financial loss is established without baseline records.",verify:"Obtain baseline, affected volume, frequency and attributable cost.",application:"Use conditional loss framing until an actual loss is documented." },
  { id:"authority",title:"Decision authority",domain:"commercial",pattern:/approve|budget|procure|owner|director|chief|board|sign.off/i,interpretation:"Role or approval references appear; purchasing authority is not verified.",verify:"Map sponsor, approver, procurement and operational owner.",application:"Prepare a defensible decision brief for the full buying group." },
  { id:"friction",title:"Organizational friction",domain:"organization",pattern:/handoff|workflow|integration|silo|process|capacity|queue|dependenc/i,interpretation:"Workflow language appears; the presence of a process is not proof of a bottleneck.",verify:"Map actual handoffs, time-to-decision and rework with permission.",application:"Offer a bounded operating-model friction diagnostic." },
  { id:"readiness",title:"Commercial readiness",domain:"commercial",pattern:/initiative|rollout|budget|deadline|launch|invest|transform|project/i,interpretation:"Initiative language appears; buying intent, mandate and timing are unknown.",verify:"Confirm live decision, urgency, sponsor, resources and authority.",application:"Qualify before proposing a paid engagement." },
  { id:"compatibility",title:"Relationship compatibility",domain:"relationship",pattern:/collaborat|partner|cross.functional|stakeholder|conflict|align|feedback/i,interpretation:"Collaboration language appears; compatibility requires evidence from both people.",verify:"Compare authorized first-person Mindprints and actual interaction examples.",application:"Offer a working agreement, not a personality compatibility prediction." },
];
const uniq = <T,>(items:T[],key:(v:T)=>string)=>items.filter((x,i)=>items.findIndex(y=>key(y)===key(x))===i);

export function buildExecutiveDecisionIntelligence(
  mp: Mindprint, model: Model, state: Pick<AppState,"settings"|"memories"|"companyWorkspaces">,
): ExecutiveDecisionIntelligence {
  const canonical = (value: string) => value.replace(/\\s+/g, " ").trim().toLowerCase();
  const eligible = uniq(mp.evidence.filter(e=>e.observationType!=="inferred" &&
    e.rawExcerpt.trim().length>12 && mp.sources.some(s=>s.id===e.sourceId &&
      s.observationType!=="inferred" && !isResearchSearchPreview(s) &&
      canonical(s.text).includes(canonical(e.rawExcerpt)))),
    e=>e.sourceId+"|"+e.rawExcerpt);
  const dimensions = defs.map(d=>{
    const hits = eligible.filter(e=>d.pattern.test(e.rawExcerpt));
    const sources = new Set(hits.map(e=>e.sourceId));
    const grade: EvidenceGrade = sources.size>=2 ? "corroborated" : hits.length ? "hypothesis" : "not_assessed";
    return { id:d.id,title:d.title,domain:d.domain,grade,evidenceCount:hits.length,
      independentSources:sources.size,
      evidence:hits.slice(0,4).map(e=>({id:e.id,quote:e.rawExcerpt.slice(0,360),source:e.sourceName,url:e.sourceUrl})),
      interpretation:hits.length?d.interpretation:"Insufficient attributable material to assess this dimension.",
      verify:d.verify,application:d.application,
    };
  });
  const sales=buildSellToThem(mp,model,state);
  const workspace=state.companyWorkspaces.find(w=>!w.deletedAt &&
    (w.members.some(m=>m.mindprintId===mp.id && m.consentStatus==="authorized") ||
      Boolean(mp.subject.company && w.name.toLowerCase()===mp.subject.company.toLowerCase())));
  const organization=buildOrganizationalIntelligence(mp,workspace);
  const qualify=(category:string,id:string,finding:string,verify:string)=>{
    const d=dimensions.find(x=>x.id===id)!;
    return {category,grade:d.grade,finding,verify};
  };
  return {
    personId:mp.id,generatedAt:new Date().toISOString(),dimensions,
    qualification:[
      qualify("Live consequential decision","decisions","A documented decision reference is not confirmation of an active buying project.","Confirm the specific live executive decision and its deadline."),
      qualify("Present operational pain","loss","Operational loss must be established with baseline data; do not invent urgency.","Verify volume, severity, recurrence and actual cost."),
      qualify("Future exposure","risk","A future risk is conditional unless supported by an explicit forecast and assumptions.","Document probability, horizon, model inputs and uncertainty."),
      qualify("Sponsor and mandate","authority","A title does not establish budget ownership or purchase authority.","Identify sponsor, budget approver, procurement and internal champion."),
      qualify("Execution capacity","readiness","A public initiative does not prove available resources.","Verify internal owners, implementation bandwidth and competing commitments."),
    ],
    economicValue:{
      potential:"Estimate total gross opportunity only from validated company baseline, scenario and timeframe.",
      attributable:"Isolate the portion that Aetheris diagnostic work could credibly influence, with alternative explanations.",
      realizable:"Discount for adoption, organizational decisions, implementation cost and uncertainty; never guarantee realization.",
    },
    engagement:{
      opening:sales.openingProblem,
      offer:"Bounded executive friction diagnostic: define the live decision, verify evidence, map handoffs and decision rights, deliver a defensible options brief and action owners.",
      riskTransfer:"Stand behind research rigor, preparation, explicit scope and agreed review milestones; do not guarantee outcomes beyond seller control.",
      liveReview:"Prefer a collaborative live proposal review to surface concerns, while allowing accessible written proposals and procurement-required documents.",
      boundaries:[
        "Do not present assumptions as discovered facts or manufacture certainty to induce urgency.",
        "Do not intentionally make false statements to elicit private information.",
        "Do not use psychological labels as proof of purchasing intent.",
        "Treat methodology claims such as 5x conversion effects, 97/3 market split and fixed price multipliers as unverified until supported.",
        ...organization.limitations,
      ],
    },
    constraints:["This framework assesses available material, not private thoughts or a person's psychological vulnerabilities.","Independent sources means distinct recorded source IDs, not guaranteed independent authorship.","Personal and company memory should remain permission-bound and auditable."],
  };
}
