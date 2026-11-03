import type { EvidenceRecord } from "./types";
import type { Claim } from "./model";
import { scoreClaim } from "./scoring";

/**
 * Cross-lens inference from *actual* attributable professional passages.
 * These scores mean strength of supporting evidence, NOT calibrated probabilities
 * of a person's hidden preferences or behavior.
 */
export type DecisionEstimate = {
  label: string;
  value: string;
  basis: "direct" | "triangulated" | "insufficient";
  rationale: string;
  claim: Claim;
  /** Number of distinct source documents supporting the hypothesis. */
  independentSources: number;
  /** Evidence support score, not a probability. */
  supportScore: number;
  validationQuestion: string;
};

type Option = { value: string; keys: string[] };
type Def = {
  label: string; direct: string[]; options: Option[]; question: string;
};

const DEFS: Def[] = [
  {
    label: "Decision speed", direct: ["decision.fast", "decision.consensus"],
    options: [
      { value: "Speed-oriented", keys: ["decision.fast", "proof.speed", "exec.focus", "comm.decisive"] },
      { value: "Deliberate / staged", keys: ["decision.consensus", "proof.pilot", "proof.roadmap", "risk.cautious"] },
    ],
    question: "How quickly do they normally approve a decision when the evidence is incomplete?",
  },
  {
    label: "Information threshold", direct: ["trust.evidence", "proof.technical"],
    options: [
      { value: "Evidence-intensive", keys: ["trust.evidence", "proof.technical", "proof.roi", "comm.data", "think.analytical"] },
      { value: "Context-led", keys: ["trust.context", "trust.rapport", "comm.story", "think.people"] },
    ],
    question: "What minimum evidence would they need before choosing an option?",
  },
  {
    label: "Risk posture", direct: ["risk.cautious", "risk.experimental"],
    options: [
      { value: "Risk-managed", keys: ["risk.cautious", "proof.pilot", "proof.technical", "trust.consistency"] },
      { value: "Experiment-led", keys: ["risk.experimental", "change.positive", "comm.exploratory", "proof.speed"] },
    ],
    question: "When a pilot fails, do they usually stop, redesign the test, or scale anyway?",
  },
  {
    label: "Need for proof", direct: ["proof.roi", "trust.evidence"],
    options: [
      { value: "Demonstration-led", keys: ["proof.roi", "proof.case", "proof.demo", "proof.pilot", "trust.evidence"] },
      { value: "Expertise / relationship-led", keys: ["trust.expertise", "trust.social", "trust.rapport", "trust.context"] },
    ],
    question: "Would a measured pilot, customer reference, or expert recommendation carry the most weight?",
  },
  {
    label: "Need for consensus", direct: ["decision.consensus"],
    options: [
      { value: "Alignment-oriented", keys: ["decision.consensus", "comm.collective", "lead.team", "trust.authority"] },
      { value: "Independent ownership", keys: ["comm.individual", "lead.accountability", "comm.decisive", "lead.autonomy"] },
    ],
    question: "Whose agreement is actually required before they proceed?",
  },
  {
    label: "Implementation concern", direct: ["decision.implementation"],
    options: [
      { value: "Implementation-focused", keys: ["decision.implementation", "think.operational", "exec.process", "proof.roadmap", "proof.pilot"] },
      { value: "Vision-first", keys: ["think.strategic", "think.conceptual", "change.positive"] },
    ],
    question: "Which implementation risk or adoption milestone would make them pause?",
  },
];

const canon = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
function dedupe(rows: EvidenceRecord[]): EvidenceRecord[] {
  const found = new Set<string>();
  return rows.filter(e => {
    if (!e || e.observationType === "inferred" || !e.sourceId || !e.rawExcerpt) return false;
    const key = e.sourceId + "|" + canon(e.rawExcerpt).slice(0, 220);
    if (found.has(key)) return false;
    found.add(key);
    return true;
  });
}

function weighted(rows: EvidenceRecord[], keys: string[]): { evidence: EvidenceRecord[]; families: number } {
  const selected = dedupe(rows.filter(e => e.signals?.some(key => keys.includes(key))));
  return { evidence: selected, families: new Set(keys.filter(key => selected.some(e => e.signals.includes(key)))).size };
}
const numberSources = (rows: EvidenceRecord[]) => new Set(rows.map(e => e.sourceId)).size;

export function triangulateDecisionTraits(evidence: EvidenceRecord[]): DecisionEstimate[] {
  const records = dedupe(evidence);
  return DEFS.map(def => {
    const scored = def.options.map(option => ({ option, ...weighted(records, option.keys) }));
    scored.sort((a,b) => (b.evidence.length + b.families * 0.5) - (a.evidence.length + a.families * 0.5));
    const best = scored[0], other = scored[1];
    const sources = numberSources(best.evidence);
    const corroborated = sources >= 2 && best.families >= 2;
    const any = best.evidence.length > 0;
    const direct = best.evidence.some(e => e.signals.some(k => def.direct.includes(k)));
    const opposing = other.evidence.length;
    const close = opposing > 0 && (other.evidence.length + other.families * 0.5) >=
      (best.evidence.length + best.families * 0.5) * 0.8;
    const basis: DecisionEstimate["basis"] = !any ? "insufficient" : direct ? "direct" : "triangulated";
    const support = scoreClaim(best.evidence, other.evidence);
    const ceiling = corroborated ? direct ? 85 : 72 : 48;
    const score = any ? Math.max(12, Math.min(ceiling, Math.round(support.score))) : 0;
    support.score = score;
    support.label = score >= 62 ? "Strong" : score >= 40 ? "Moderate" : "Emerging";
    const rationale = !any
      ? "No usable decision-related source passages were found."
      : (close ? "Competing signals appear in the evidence; this is a mixed working hypothesis. " : "") +
        (corroborated ? "Corroborated across independent saved sources and signal families." :
          "Indirect or limited source coverage; verify before acting.");
    const value = !any ? "Insufficient evidence" : close ? "Mixed / context-dependent" :
      (corroborated ? "Likely " : "Possible ") + best.option.value.toLowerCase();
    return {
      label: def.label, value, basis, rationale, claim: {
        key: "decision.triangulated." + def.label.toLowerCase().replace(/[^a-z]+/g, "."),
        label: def.label,
        statement: rationale + " Candidate: " + value + " (not a measured personal trait).",
        evidence: best.evidence.slice(0, 8), contradicting: other.evidence.slice(0, 6), confidence: support,
      },
      independentSources: sources, supportScore: score, validationQuestion: def.question,
    };
  });
}
