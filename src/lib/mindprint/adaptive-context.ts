// Person-first contextual exploration. No network calls, personality inference,
// or persisted duplicate evidence. The source quote remains the authority.
import { withRecoveredEvidence } from "./extract";
import { canonicalSourceUrl, isSubstantivePassage, normalizedText } from "./facts-only";
import type { EvidenceRecord, Mindprint } from "./types";

export type Intent = "understand" | "decisions" | "communication" | "connections" | "meeting";
export type ContextLink = { kind: "stated reason" | "stated purpose" | "contrast"; statement: string; context: string };
export type ContextFinding = { evidence: EvidenceRecord; link?: ContextLink; terms: string[]; topic: string };
const STOP = new Set("about above across actually after also among and another are based been before being between both business can could did does during each every first for from further had has have here how into its just like make many may meeting more most much must new not now only other our out over person professional said same should some such than that the their them then there these they this those through too under upon use used using very was were what when where which while who why will with within would you your".split(" "));
export function contextTerms(value: string): string[] {
  return [...new Set((value.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) ?? [])
    .map(w => w.length > 5 ? w.replace(/(?:ies)$/, "y").replace(/s$/, "") : w)
    .filter(w => !STOP.has(w)))];
}
const personal = /\b(?:diagnos\w*|medical|religio\w*|politic\w*|sexual|ethnic\w*|trauma|home address|phone number|personal email)\b/i;
// Explicit linguistic relationships only; no temporal/causal guesses from co-occurrence.
// Keep verbatim clauses and the full sentence so the reader can verify context.
export function contextualLink(text: string): ContextLink | undefined {
  if (!isSubstantivePassage(text) || personal.test(text) || /\?/.test(text)) return;
  const m = text.match(/^(.+?)\s+(because of|because|in order to|so that|but|whereas)\s+(.+)$/i);
  if (!m) return;
  const statement = m[1].trim(), context = m[3].trim();
  if (statement.split(/\s+/).length < 4 || context.split(/\s+/).length < 3) return;
  // Do not turn hypothetical, conditional, negated reasons into actual decisions.
  if (/\b(?:if|might|could|would|hypothetically|unless|not because)\b/i.test(text)) return;
  const kind = /^because/i.test(m[2]) ? "stated reason" : /^(?:in order to|so that)$/i.test(m[2]) ? "stated purpose" : "contrast";
  return { kind, statement, context };
}
const TOPICS: Record<string,string> = {
  "strategic thinking":"Strategy", "decision":"Decisions", "execution":"Execution",
  "leadership":"Leadership", "priorities":"Priorities", "communication":"Communication",
  "relationship style":"Collaboration", "change orientation":"Change", "learning":"Learning",
  "risk":"Risk context", "trust":"Trust context", "attention":"Professional focus",
  "language":"Language", "buying signals":"Business context",
};
const weights: Record<Intent,string[]> = {
  understand: ["strategic thinking","leadership","execution","priorities","learning"],
  decisions: ["decision","risk","strategic thinking","change orientation"],
  communication: ["communication","language","relationship style"],
  connections: ["relationship style","leadership","execution","priorities"],
  meeting: ["priorities","execution","decision","relationship style"],
};
export function contextualFindings(mp: Mindprint): ContextFinding[] {
  const identity = new Set(contextTerms([mp.subject.name,mp.subject.company,mp.subject.role].join(" ")));
  return withRecoveredEvidence(mp).evidence.filter(e => !personal.test(e.rawExcerpt)).map(e => ({
    evidence: e, link: contextualLink(e.rawExcerpt),
    terms: contextTerms(e.rawExcerpt).filter(t => !identity.has(t)),
    topic: TOPICS[e.category] ?? "Documented work",
  }));
}
export function rankContext(findings: ContextFinding[], intent: Intent, query = ""): ContextFinding[] {
  const terms = contextTerms(query);
  const score = (f: ContextFinding) => {
    const match = terms.filter(t => f.terms.includes(t) || contextTerms(f.topic).includes(t)).length;
    return { match, rank: match * 10 + (weights[intent].includes(f.evidence.category) ? 2 : 0) + (f.link ? 1 : 0) };
  };
  return findings.map(f => ({f,...score(f)})).filter(x => !terms.length || x.match > 0)
    .sort((a,b) => b.rank-a.rank || b.f.evidence.sourceReliability-a.f.evidence.sourceReliability)
    .map(x => x.f);
}
export function contextBranches(findings: ContextFinding[], intent: Intent, query = "") {
  const groups = new Map<string,ContextFinding[]>();
  for (const f of rankContext(findings,intent,query)) {
    const key = f.link ? f.link.kind === "stated reason" ? "Stated reasons" : f.link.kind === "stated purpose" ? "Stated purposes" : "Stated contrasts" : f.topic;
    const group = groups.get(key) ?? [];
    group.push(f); groups.set(key,group);
  }
  return [...groups].map(([label, rows]) => ({label,rows}));
}
// Shared distinctive terms suggest a topic to explore, not a relationship or causation.
export function relatedContext(finding: ContextFinding, findings: ContextFinding[]) {
  const counts = new Map<string,number>();
  for (const f of findings) for (const term of f.terms) counts.set(term,(counts.get(term) ?? 0)+1);
  const phrases = (value: string) => {
    const tokens = value.toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? [];
    return tokens.slice(0,-1).flatMap((word,i) =>
      word.length >= 4 && tokens[i+1].length >= 4 && !STOP.has(word) && !STOP.has(tokens[i+1]) ? [word+" "+tokens[i+1]] : []);
  };
  const ownPhrases = new Set(phrases(finding.evidence.rawExcerpt));
  return findings.filter(f => normalizedText(f.evidence.rawExcerpt) !== normalizedText(finding.evidence.rawExcerpt))
    .map(f => {
      const shared = f.terms.filter(t => finding.terms.includes(t) && (counts.get(t) ?? 0) <= Math.max(2,findings.length*.35));
      const exact = [...new Set(phrases(f.evidence.rawExcerpt).filter(p => ownPhrases.has(p) &&
        contextTerms(p).some(t => shared.includes(t))))];
      return {finding:f, shared:[...new Set([...exact,...shared])], linked: exact.length > 0 || shared.length >= 2};
    })
    .filter(f => f.linked).sort((a,b) => b.shared.length-a.shared.length);
}
export function contextSourceCount(findings: ContextFinding[]) {
  return new Set(findings.map(f => f.evidence.sourceUrl ? canonicalSourceUrl(f.evidence.sourceUrl) : f.evidence.sourceId)).size;
}
export function explorationQuestion(f: ContextFinding, intent: Intent) {
  if (intent === "meeting" || intent === "decisions") {
    if (f.link?.kind === "stated reason") return "What alternatives were considered, and how was this reason weighed?";
    if (f.link?.kind === "stated purpose") return "How did you measure whether this objective was achieved?";
    if (f.link?.kind === "contrast") return "What circumstances explain this contrast?";
  }
  if (intent === "connections") return "What experience or capabilities could complement this documented work?";
  if (intent === "communication") return "What audience and situation shaped this statement?";
  return "What additional context or examples would help establish what this statement means in practice?";
}
