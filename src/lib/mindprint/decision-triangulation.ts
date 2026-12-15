import type { EvidenceRecord, Mindprint } from "./types";
import { canonicalSourceUrl, eligibleEvidence, isAttributedSpeech } from "./facts-only";
import type { Claim } from "./model";
import type { Dossier, Cited } from "./dossier";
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
  /** Cited scan interpretations, kept distinct from direct observed source records. */
  dossierCitations: Cited[];
};

type Option = { value: string; keys: string[] };
type Def = {
  label: string; direct: string[]; options: Option[]; question: string; dossierTerms: RegExp;
};

const DEFS: Def[] = [
  {
    label: "Decision speed", direct: ["decision.fast", "decision.consensus"], dossierTerms: /decision speed|pace|quick|fast|deliberat|urgency|rapid/i,
    options: [
      { value: "Speed-oriented", keys: ["decision.fast", "proof.speed", "exec.focus", "comm.decisive"] },
      { value: "Deliberate / staged", keys: ["decision.consensus", "proof.pilot", "proof.roadmap", "risk.cautious"] },
    ],
    question: "How quickly do they normally approve a decision when the evidence is incomplete?",
  },
  {
    label: "Information threshold", direct: ["trust.evidence", "proof.technical"], dossierTerms: /information|evidence|data|analyt|research|detail|metric/i,
    options: [
      { value: "Evidence-intensive", keys: ["trust.evidence", "proof.technical", "proof.roi", "comm.data", "think.analytical"] },
      { value: "Context-led", keys: ["trust.context", "trust.rapport", "comm.story", "think.people"] },
    ],
    question: "What minimum evidence would they need before choosing an option?",
  },
  {
    label: "Risk posture", direct: ["risk.cautious", "risk.experimental"], dossierTerms: /risk|cautio|uncertain|experiment|pilot|safety/i,
    options: [
      { value: "Risk-managed", keys: ["risk.cautious", "proof.pilot", "proof.technical", "trust.consistency"] },
      { value: "Experiment-led", keys: ["risk.experimental", "change.positive", "comm.exploratory", "proof.speed"] },
    ],
    question: "When a pilot fails, do they usually stop, redesign the test, or scale anyway?",
  },
  {
    label: "Need for proof", direct: ["proof.roi", "trust.evidence"], dossierTerms: /proof|validat|roi|case stud|demo|result|reference/i,
    options: [
      { value: "Demonstration-led", keys: ["proof.roi", "proof.case", "proof.demo", "proof.pilot", "trust.evidence"] },
      { value: "Expertise / relationship-led", keys: ["trust.expertise", "trust.social", "trust.rapport", "trust.context"] },
    ],
    question: "Would a measured pilot, customer reference, or expert recommendation carry the most weight?",
  },
  {
    label: "Need for consensus", direct: ["decision.consensus"], dossierTerms: /consensus|align|stakeholder|collaborat|approval|team/i,
    options: [
      { value: "Alignment-oriented", keys: ["decision.consensus", "comm.collective", "lead.team", "trust.authority"] },
      { value: "Independent ownership", keys: ["comm.individual", "lead.accountability", "comm.decisive", "lead.autonomy"] },
    ],
    question: "Whose agreement is actually required before they proceed?",
  },
  {
    label: "Implementation concern", direct: ["decision.implementation"], dossierTerms: /implement|execution|rollout|adoption|delivery|operat|migration/i,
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
    const key = canon(e.rawExcerpt);
    if (found.has(key)) return false;
    found.add(key);
    return true;
  });
}

function weighted(rows: EvidenceRecord[], keys: string[]): { evidence: EvidenceRecord[]; families: number } {
  const selected = dedupe(rows.filter(e => e.signals?.some(key => keys.includes(key))));
  return { evidence: selected, families: new Set(keys.filter(key => selected.some(e => e.signals.includes(key)))).size };
}
const sourceKey = (e: EvidenceRecord) => e.sourceUrl ? canonicalSourceUrl(e.sourceUrl) : e.sourceId;
const numberSources = (rows: EvidenceRecord[]) => new Set(rows.map(sourceKey)).size;

export function triangulateDecisionTraits(evidence: EvidenceRecord[], dossier?: Dossier): DecisionEstimate[] {
  const records = dedupe(evidence);
  return DEFS.map(def => {
    const scored = def.options.map(option => {
      // A controlled pilot to reduce risk is not evidence of an opposing
      // risk appetite merely because the extractor also tags it as experimentation.
      const candidates = def.label === "Risk posture" && option.value === "Experiment-led"
        ? records.filter(e => !(e.signals.includes("risk.cautious") &&
          /\b(?:reduc\w*|mitigat\w*|minimi[sz]\w*|manag\w*|limit\w*|control\w*)\b.{0,70}\b(?:risk|downside|exposure|uncertainty)\b/i.test(e.rawExcerpt)))
        : records;
      return { option, ...weighted(candidates, option.keys) };
    });
    scored.sort((a,b) => (b.evidence.length + b.families * 0.5) - (a.evidence.length + a.families * 0.5));
    const best = scored[0], other = scored[1];
    const sources = numberSources(best.evidence);
    const corroborated = sources >= 2 && best.families >= 2;
    const any = best.evidence.length > 0;
    const direct = best.evidence.some(e => e.signals.some(k => def.direct.includes(k)));
    const opposing = other.evidence.length;
    const close = opposing > 0 && (other.evidence.length + other.families * 0.5) >=
      (best.evidence.length + best.families * 0.5) * 0.8;
    // Cross-check both work-style and decision-style interpretations. The
    // caller verifies these citations against the saved source corpus.
    const citedTraits = [...(dossier?.psychology?.decisionStyle ?? []),
      ...(dossier?.psychology?.workingStyle ?? [])];
    const relevantTraits = citedTraits.filter(trait => def.dossierTerms.test(trait.label + " " + trait.explanation));
    const dossierCitations = relevantTraits.flatMap(trait => trait.evidence ?? []).filter(cite => {
      try { return cite.text.trim().length >= 12 && ["https:", "http:"].includes(new URL(cite.sourceUrl).protocol); }
      catch { return false; }
    }).filter((cite, idx, all) => all.findIndex(x => x.sourceUrl === cite.sourceUrl && x.text === cite.text) === idx).slice(0, 3);
    const dossierOnly = !any && dossierCitations.length > 0;
    const basis: DecisionEstimate["basis"] = dossierOnly ? "triangulated" : !any ? "insufficient" : direct ? "direct" : "triangulated";
    const support = scoreClaim(best.evidence, other.evidence);
    const ceiling = corroborated ? direct ? 85 : 72 : 48;
    const score = any ? Math.max(12, Math.min(ceiling, Math.round(support.score))) :
      dossierOnly ? Math.min(55, 30 + new Set(dossierCitations.map(x => x.sourceUrl)).size * 8) : 0;
    support.score = score;
    support.label = score >= 62 ? "Strong" : score >= 40 ? "Moderate" : "Emerging";
    const rationale = dossierOnly ? "A cited scan interpretation suggests this topic, but no matching independent decision signals were extracted. Review the citation and verify directly." : !any
      ? "No usable decision-related source passages were found."
      : (close ? "Competing signals appear in the evidence; this is a mixed working hypothesis. " : "") +
        (corroborated ? "Corroborated across independent saved sources and signal families." :
          "Indirect or limited source coverage; verify before acting.");
    const value = dossierOnly ? "Possible: " + relevantTraits[0].label.slice(0, 65) : !any ? "Not observed" : close ? "Mixed / context-dependent" :
      (corroborated ? "Likely " : "Possible ") + best.option.value.toLowerCase();
    return {
      label: def.label, value, basis, rationale, claim: {
        key: "decision.triangulated." + def.label.toLowerCase().replace(/[^a-z]+/g, "."),
        label: def.label,
        statement: rationale + " Candidate: " + value + " (not a measured personal trait).",
        evidence: best.evidence.slice(0, 8), contradicting: other.evidence.slice(0, 6), confidence: support,
      },
      independentSources: sources || new Set(dossierCitations.map(x => x.sourceUrl)).size, supportScore: score, validationQuestion: def.question, dossierCitations,
    };
  });
}

/** One evidence gate for report panels and the behavioral model. Use the saved
 * source URL, not a potentially stale citation URL on an evidence record.
 * Third-party descriptions are not proof of a person's decision preferences. */
export function verifiedDecisionEstimates(mp: Mindprint, records: EvidenceRecord[] = mp.evidence): DecisionEstimate[] {
  const docs = new Map(mp.sources.filter(s => isAttributedSpeech(s, mp) || mp.demo).map(s => [s.id, s]));
  const verified = eligibleEvidence(mp, records).flatMap(e => {
    const source = docs.get(e.sourceId);
    return source ? [{ ...e, sourceUrl: source.url, sourceType: source.type, sourceName: source.name }] : [];
  });
  return triangulateDecisionTraits(verified);
}
