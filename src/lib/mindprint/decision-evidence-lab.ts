/**
 * Decision and Evidence Lab.
 *
 * A non-diagnostic forensic workbench. Separates original decisions from
 * retellings, distinguishes role/context from preferences, and asks what
 * observation could falsify the preferred interpretation.
 *
 * Do not derive a private person's psychology, mental health, vulnerabilities,
 * or personal-life events from public text. Do not use for automated employment
 * or other consequential decisions about people.
 */
import type { Mindprint, SourceDocument, EvidenceRecord } from "./types";
import type { Model } from "./model";
import { evidenceFingerprint, buildForensicCasebook } from "./forensic-casebook";

export interface ProfessionalDecisionCase {
  id: string;
  title: string;
  date: string;
  situation: string;
  alternatives: string;
  constraints: string;
  reason: string;
  decision: string;
  outcome: string;
  evidenceUrl: string;
  sourceStatus: "user_provided" | "documented";
  createdAt: string;
  updatedAt: string;
}

export interface SourceFamily {
  id: string;
  label: string;
  sourceIds: string[];
  excerptCount: number;
  duplicates: number;
  caveat: string;
}
export interface ObservationChallenge {
  id: string;
  statement: string;
  explanation: string;
  otherExplanations: string[];
  diagnosticQuestion: string;
  testableBy: string;
  matchedExcerpts: number;
  supportingCaseIds: string[];
  status: "unsupported" | "communication_only" | "decision_examples_available";
}
export interface InformationGap {
  id: string; title: string; question: string; value: "high" | "medium";
  reason: string; followUp: string;
}
export interface DecisionLab {
  cases: ProfessionalDecisionCase[];
  sourceFamilies: SourceFamily[];
  challenges: ObservationChallenge[];
  informationGaps: InformationGap[];
  contextWarnings: string[];
  audit: {
    sourceCount: number;
    families: number;
    copiedPassages: number;
    uniquePassages: number;
    documentedDecisions: number;
    outcomeRecorded: number;
    decisionWithAlternatives: number;
  };
}

function domain(url: string): string | null {
  try {
    const u = new URL(url);
    if (!["http:", "https:"].includes(u.protocol)) return null;
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch { return null; }
}
const clean = (x: string) => (x ?? "").trim().slice(0, 4000);

/** Refuse malformed or oversized persisted records instead of trusting browser storage. */
export function normalizeDecisionCases(value: unknown): ProfessionalDecisionCase[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const valid: ProfessionalDecisionCase[] = [];
  for (const item of value.slice(0, 100)) {
    if (!item || typeof item !== "object") continue;
    const x = item as Record<string, unknown>;
    if (typeof x.id !== "string" || !/^[a-zA-Z0-9_-]{3,100}$/.test(x.id) || seen.has(x.id) ||
      typeof x.title !== "string" || !x.title.trim() || typeof x.decision !== "string" || !x.decision.trim()) continue;
    seen.add(x.id);
    const str = (k: string) => typeof x[k] === "string" ? clean(x[k] as string) : "";
    const date = str("date");
    valid.push({
      id: x.id, title: str("title").slice(0, 180), decision: str("decision"),
      date: Number.isFinite(Date.parse(date)) ? new Date(date).toISOString().slice(0, 10) : "",
      situation: str("situation"), alternatives: str("alternatives"),
      constraints: str("constraints"), reason: str("reason"),
      outcome: str("outcome"),
      evidenceUrl: domain(str("evidenceUrl")) ? str("evidenceUrl").slice(0, 1000) : "",
      sourceStatus: x.sourceStatus === "documented" && domain(str("evidenceUrl")) ? "documented" : "user_provided",
      createdAt: str("createdAt") || "1970-01-01T00:00:00Z",
      updatedAt: str("updatedAt") || str("createdAt") || "1970-01-01T00:00:00Z",
    });
  }
  return valid;
}

export function sourceFamilies(sources: SourceDocument[], evidence: EvidenceRecord[]): SourceFamily[] {
  const bySource = new Map(sources.map(s => [s.id, s]));
  const passageMap = new Map<string, Set<string>>();
  for (const e of evidence) {
    if (e.observationType === "inferred" || !bySource.has(e.sourceId) || !e.rawExcerpt?.trim()) continue;
    const fp = evidenceFingerprint(e.rawExcerpt);
    if (fp.length < 16) continue;
    if (!passageMap.has(fp)) passageMap.set(fp, new Set());
    passageMap.get(fp)!.add(e.sourceId);
  }
  // Family: shared original host is only a *possible* publication family.
  // Identical text across different hosts is labeled mirrored, never independent.
  const familyMap = new Map<string, Set<string>>();
  for (const s of sources) {
    const host = s.url ? domain(s.url) : null;
    const key = host ? "host:" + host : "local:" + s.id;
    if (!familyMap.has(key)) familyMap.set(key, new Set());
    familyMap.get(key)!.add(s.id);
  }
  // Connect source groups when they publish identical excerpts.
  const ids = [...familyMap.keys()];
  const parent = new Map(ids.map(x => [x, x]));
  const root = (v: string): string => {
    let x = v;
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  const join = (a: string, b: string) => { const x = root(a), y = root(b); if (x !== y) parent.set(y, x); };
  const sourceParent = new Map<string, string>();
  for (const [k, values] of familyMap) for (const id of values) sourceParent.set(id, k);
  for (const refs of passageMap.values()) {
    const matches = [...refs];
    for (let j = 1; j < matches.length; j++) {
      const a = sourceParent.get(matches[0]), b = sourceParent.get(matches[j]);
      if (a && b) join(a, b);
    }
  }
  const joined = new Map<string, Set<string>>();
  for (const [id, key] of sourceParent) {
    const k = root(key);
    if (!joined.has(k)) joined.set(k, new Set());
    joined.get(k)!.add(id);
  }
  return [...joined.entries()].map(([key, refs], i) => {
    const related = [...refs];
    const matched = [...passageMap.values()].filter(set => related.some(id => set.has(id)));
    return {
      id: "family-" + i, label: key.startsWith("host:") ? key.slice(5) : "Local or mirrored sources",
      sourceIds: related, excerptCount: matched.length,
      duplicates: matched.reduce((n, set) => n + Math.max(0, [...set].filter(id => refs.has(id)).length - 1), 0),
      caveat: "A source family is a grouping by publisher domain or identical quoted text, not proof of common authorship or truly independent reporting.",
    };
  }).sort((a, b) => b.sourceIds.length - a.sourceIds.length || a.label.localeCompare(b.label));
}

const CHALLENGE_DEFS = [
  {
    id: "measurement", statement: "Decisions use measurable evidence",
    signals: ["trust.evidence", "comm.data", "think.analytical", "proof.roi"],
    explanation: "Public communications discuss data, measurements, evidence or return on investment.",
    otherExplanations: [
      "The person's role demands written metrics regardless of personal preference.",
      "A communications team prepared or edited the cited message.",
      "The topic involved data even if the person's actual decisions do not.",
    ],
    diagnosticQuestion: "Describe a recent decision made with incomplete information. What tradeoffs mattered most?",
    testableBy: "A voluntarily provided decision record showing actual alternatives, information available, choice and outcome.",
  },
  {
    id: "process", statement: "Decisions prioritize operational clarity",
    signals: ["exec.process", "lead.accountability", "think.operational", "decision.implementation"],
    explanation: "Published language emphasizes procedures, ownership or implementation.",
    otherExplanations: [
      "The documented project required formal process because of regulatory or customer requirements.",
      "The role rewards operational language even if the individual prefers improvisation.",
      "The examples were selected because those projects succeeded.",
    ],
    diagnosticQuestion: "What recent problem did you solve without a standard process, and why was that appropriate?",
    testableBy: "A documented example showing when a process was deliberately skipped or changed.",
  },
  {
    id: "experimentation", statement: "New approaches are evaluated through pilots",
    signals: ["proof.pilot", "risk.experimental", "change.positive"],
    explanation: "Public statements mention trials, iteration or controlled experiments.",
    otherExplanations: [
      "Company policy required a pilot.",
      "A pilot occurred because the budget or scope was constrained.",
      "The published example reflects a successful outlier rather than a recurring habit.",
    ],
    diagnosticQuestion: "Tell me about an initiative launched without a pilot. How was that decision reached?",
    testableBy: "Two dated professional decisions with different risk constraints and explicit choices.",
  },
  {
    id: "collaboration", statement: "Collaboration is emphasized in decisions",
    signals: ["lead.team", "decision.consensus", "lead.autonomy", "trust.rapport"],
    explanation: "Public language frequently references shared effort, autonomy or consultation.",
    otherExplanations: [
      "Team-oriented language is expected from leaders regardless of their internal decision process.",
      "A specific employer promoted shared credit as part of its public communications.",
      "Public recognition does not establish how disagreement was handled.",
    ],
    diagnosticQuestion: "In a recent disagreement, who decided and what changed after feedback?",
    testableBy: "An authorized meeting summary or decision ledger capturing roles, options, disagreement and resolution.",
  },
] as const;

export function buildDecisionLab(mp: Mindprint, model: Model): DecisionLab {
  const cases = normalizeDecisionCases(mp.decisionCases);
  const families = sourceFamilies(mp.sources, mp.evidence);
  const book = buildForensicCasebook(mp, model);
  const challenges: ObservationChallenge[] = CHALLENGE_DEFS.map(h => {
    const matching = book.matrix.filter(e => {
      const source = mp.evidence.find(x => x.id === e.id);
      return !!source && h.signals.some(s => source.signals.includes(s));
    });
    return {
      id: h.id, statement: h.statement, explanation: h.explanation,
      otherExplanations: [...h.otherExplanations], diagnosticQuestion: h.diagnosticQuestion,
      testableBy: h.testableBy, matchedExcerpts: matching.length,
      supportingCaseIds: cases.filter(c => c.reason || c.alternatives).map(c => c.id),
      status: !matching.length && !cases.length ? "unsupported" : cases.some(c => c.reason && c.alternatives)
        ? "decision_examples_available" : "communication_only",
    };
  });
  const gaps: InformationGap[] = [
    {
      id: "authorship", title: "Authorship and independence",
      value: "high", question: "Did the subject create this content themselves or was it written on their behalf?",
      reason: "This separates the person's recorded professional words from company messaging and syndication.",
      followUp: "Ask for a first-person interview, approved meeting transcript or directly authored explanation.",
    },
    {
      id: "decision", title: "Actual choice rather than stated preference", value: "high",
      question: "What documented choice did they make when at least two viable alternatives existed?",
      reason: "A decision with meaningful alternatives is more informative than generic values language.",
      followUp: "Request a voluntary decision example with alternatives, constraints and subsequent result.",
    },
    {
      id: "context", title: "Role and context confounders", value: "high",
      question: "Would someone in the same role have been required to make the same choice?",
      reason: "Job requirements and company policy can explain behavior without implying a personal trait.",
      followUp: "Compare decisions under different budgets, responsibilities or policies.",
    },
    {
      id: "counterexample", title: "Falsifying example", value: "high",
      question: "What real example contradicts the most compelling current explanation?",
      reason: "Looking for contradictory cases reduces confirmation bias and overfitting.",
      followUp: "Document a dated counterexample and state which interpretation it challenges.",
    },
    {
      id: "outcome", title: "Outcome verification", value: "medium",
      question: "What actually happened after the choice, and was the original expectation correct?",
      reason: "Observed outcomes can be compared with the rationale without treating hindsight as a motive.",
      followUp: "Add a later outcome, keeping original rationale unchanged.",
    },
  ];
  const contextWarnings = [
    "Professional role requirements may explain behavior that resembles an individual preference.",
    "Public messages may be edited, selected for positive outcomes, or written by others.",
    "An inference is not causal evidence: comparable events may be caused by organizational context.",
    "Silence and absence of public posts are not evidence of a private life event or emotional state.",
  ];
  if (families.length < 2) contextWarnings.push("Fewer than two source families: independent corroboration is currently limited.");
  if (!cases.some(x => x.outcome)) contextWarnings.push("No recorded outcomes: the model cannot be checked against what happened afterward.");
  return {
    cases, sourceFamilies: families, challenges, informationGaps: gaps,
    contextWarnings,
    audit: {
      sourceCount: mp.sources.length, families: families.length,
      copiedPassages: families.reduce((n, f) => n + f.duplicates, 0),
      uniquePassages: book.audit.uniqueExcerpts,
      documentedDecisions: cases.length,
      outcomeRecorded: cases.filter(c => c.outcome).length,
      decisionWithAlternatives: cases.filter(c => c.alternatives).length,
    },
  };
}
