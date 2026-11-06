import type { CompanyWorkspace, EvidenceRecord, Mindprint } from "./types";

export type IntelligencePillar = "identity" | "flow" | "governance" | "knowledge";
export type IntelligenceStatus = "observed" | "hypothesis" | "insufficient_evidence";
export interface IntelligenceFinding {
  id: IntelligencePillar;
  label: string;
  status: IntelligenceStatus;
  statement: string;
  evidence: { id: string; excerpt: string; source: string; url?: string }[];
  sourceCount: number;
  nextValidation: string;
  intervention: string;
  /** Evidence coverage index, not a probability of behavior or a psychological score. */
  coverage: number;
}
export interface IntelligenceMap {
  findings: IntelligenceFinding[];
  bottlenecks: { label: string; rationale: string; status: IntelligenceStatus }[];
  limitations: string[];
}

const defs: Record<IntelligencePillar, { label: string; pattern: RegExp; statement: string; validation: string; intervention: string }> = {
  identity: {
    label: "Narrative and identity",
    pattern: /mission|founder|heritage|values|purpose|vision|brand|story|identity|history|culture/i,
    statement: "Professional material contains identity, purpose or narrative language. Compare what is claimed with independently documented action before drawing a conclusion.",
    validation: "Compare dated leadership statements with documented milestones and independent records; identify omissions without presuming deception.",
    intervention: "Document a source-linked organizational narrative with clearly separated claims, timelines and open questions.",
  },
  flow: {
    label: "Operational flow and constraints",
    pattern: /handoff|workflow|process|operation|bottleneck|delay|delivery|automation|capacity|dependency|release|incident|pipeline/i,
    statement: "Professional material discusses operations or workflow. This does not establish an actual bottleneck.",
    validation: "Review dated handoffs, queue times, rework, approval rules and unplanned work before describing an operational constraint.",
    intervention: "Map the work from request to outcome; protect constraints, shorten feedback loops and test one measurable change.",
  },
  governance: {
    label: "Purpose and governance",
    pattern: /accountab|strategy|quality|safety|margin|quarter|financial|stakeholder|engineering|customer|reliab|incentive|risk/i,
    statement: "Professional material discusses performance, governance, priorities or accountability. Incentive conflict remains unverified.",
    validation: "Compare operating KPIs with financial incentives and decision rights; ask whether quality and customer outcomes are measured.",
    intervention: "Pair financial indicators with operational quality, customer results and long-term capability measures.",
  },
  knowledge: {
    label: "Knowledge and communication",
    pattern: /communicat|document|learn|feedback|explain|brief|knowledge|teach|train|collaborat|meeting|decision|information/i,
    statement: "Professional material discusses knowledge sharing, communication or decisions. Its effectiveness cannot be inferred from keywords.",
    validation: "Review decision logs, documented handoffs, feedback cycles and actual conversations from authorized sources.",
    intervention: "Combine concise decision summaries with linked rationale, competing interpretations and follow-up ownership.",
  },
};
const sample = (e: EvidenceRecord) => ({
  id: e.id,
  excerpt: e.rawExcerpt.slice(0, 400),
  source: e.sourceName,
  url: e.sourceUrl,
});

export function buildOrganizationalIntelligence(mp: Mindprint, workspace?: CompanyWorkspace): IntelligenceMap {
  const valid = mp.evidence.filter(e =>
    e.observationType !== "inferred" && e.rawExcerpt.trim().length > 9 &&
    mp.sources.some(s => s.id === e.sourceId && s.observationType !== "inferred")
  );
  const findings = (Object.keys(defs) as IntelligencePillar[]).map(id => {
    const d = defs[id];
    const hits = valid.filter(e => d.pattern.test(e.rawExcerpt));
    const uniqueSources = new Set(hits.map(e => e.sourceId));
    const evidence = hits.filter((e, i, all) => all.findIndex(x => x.sourceId === e.sourceId && x.rawExcerpt === e.rawExcerpt) === i).slice(0, 4).map(sample);
    const coverage = Math.min(100, hits.length * 12 + Math.max(0, uniqueSources.size - 1) * 14);
    const status: IntelligenceStatus = uniqueSources.size >= 2 ? "observed" : hits.length ? "hypothesis" : "insufficient_evidence";
    return {
      id, label: d.label, status,
      statement: hits.length ? d.statement : "Insufficient attributable material to assess this dimension.",
      evidence, sourceCount: uniqueSources.size, coverage,
      nextValidation: d.validation, intervention: d.intervention,
    } satisfies IntelligenceFinding;
  });
  const confirmed = (workspace?.relationships ?? []).filter(link => !link.deletedAt && link.status === "confirmed");
  const handoffs = confirmed.filter(link => link.type === "handoff");
  const bottlenecks = handoffs.length > 0 ? [{
    label: "Documented handoff relationships",
    rationale: `${handoffs.length} owner-confirmed workflow handoff(s) are recorded. The existence of a handoff alone is not evidence of a delay or bottleneck.`,
    status: "observed" as IntelligenceStatus,
  }] : [{
    label: "Operational dependency mapping",
    rationale: "No owner-confirmed handoff edges are available. Do not infer organizational reporting lines or bottlenecks from profile language.",
    status: "insufficient_evidence" as IntelligenceStatus,
  }];
  const limitations = [
    "Evidence coverage is a count-weighted indicator, not a probability of personality, buying behavior or business failure.",
    "Person-level statements are not proof of an organization's actual processes or governance.",
    ...(workspace ? ["Company workspace links reflect owner-entered data; verify permissions and independent operational records before sharing."] : ["No linked company workspace was available for process validation."]),
  ];
  return { findings, bottlenecks, limitations };
}
