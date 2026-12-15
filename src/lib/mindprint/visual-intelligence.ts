import { withRecoveredEvidence } from "./extract";
import { normalizedText } from "./facts-only";
import type { Claim } from "./model";
import type { CompanyWorkspace, EvidenceRecord, Mindprint, Relationship } from "./types";
import { comparePair, extractCollaborationSignals, type PersonSignals, type SignalGroup } from "./collaboration";

export const VISUAL_AREAS: { key: SignalGroup; label: string }[] = [
  { key: "thinking", label: "Thinking" }, { key: "decision", label: "Decisions" },
  { key: "trust", label: "Trust signals" }, { key: "proof", label: "Proof" },
  { key: "leadership", label: "Leadership" }, { key: "priorities", label: "Priorities" },
];
export const percent = (n: unknown): number | null => typeof n === "number" && Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
export function uniqueVisualEvidence(claims: Claim[]): EvidenceRecord[] {
  const records = new Map<string, EvidenceRecord>();
  for (const claim of claims) for (const e of [...claim.evidence, ...claim.contradicting]) {
    if (!e.sourceName?.trim() || !e.rawExcerpt?.trim()) continue;
    records.set(normalizedText(e.rawExcerpt), e);
  }
  return [...records.values()];
}
export interface VisualHistoryPoint { date: string; confidence: number | null; evidence: number | null; current: boolean }
export function visualHistory(mp: Mindprint, confidence: number, count: number): VisualHistoryPoint[] {
  const rows = [...(mp.snapshots ?? []).map(s => ({ date: s.date, confidence: percent(s.overall), evidence: Number.isFinite(s.evidenceCount) && s.evidenceCount >= 0 ? s.evidenceCount : null, current: false })),
    { date: mp.updatedAt, confidence: percent(confidence), evidence: Number.isFinite(count) && count >= 0 ? count : null, current: true }];
  const dated = new Map<string, VisualHistoryPoint>();
  for (const row of rows) if (Number.isFinite(Date.parse(row.date))) dated.set(new Date(row.date).toISOString(), row);
  return [...dated.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}
export interface VisualPerson {
  signals: PersonSignals;
  id: string;
  name: string;
  records: EvidenceRecord[];
  areas: { key: SignalGroup; label: string; count: number; claims: Claim[] }[];
  sourceCount: number;
  observed: number;
  provided: number;
  inferred: number;
  history: VisualHistoryPoint[];
  quadrant: { x: number; y: number } | null;
}
export function buildVisualPeople(people: Mindprint[]): VisualPerson[] {
  return [...new Map(people.map(p => [p.id, p])).values()].slice(0, 4).map(mp => {
    const recovered = withRecoveredEvidence(mp);
    const signals = extractCollaborationSignals(recovered);
    const claims = [...Object.values(signals.groups).flat(), ...signals.communication.map(d => d.claim)];
    // Count recovered professional observations even if no preset chart axis matches.
    const records = [...new Map([...recovered.evidence, ...uniqueVisualEvidence(claims)].map(e => [normalizedText(e.rawExcerpt), e])).values()];
    const mode = signals.communication.find(d => d.key === "mode");
    const length = signals.communication.find(d => d.key === "length");
    const x = percent(mode?.position), y = percent(length?.position);
    return {
      signals, id: mp.id, name: mp.subject.name,
      records,
      areas: VISUAL_AREAS.map(area => ({ ...area, claims: signals.groups[area.key], count: uniqueVisualEvidence(signals.groups[area.key]).length })),
      sourceCount: new Set(records.map(e => e.sourceId)).size,
      observed: records.filter(e => e.observationType === "observed").length,
      provided: records.filter(e => e.observationType === "user_provided").length,
      inferred: records.filter(e => e.observationType === "inferred").length,
      history: visualHistory(mp, signals.model.overall.score, signals.model.evidenceCount),
      quadrant: x === null || y === null ? null : { x, y },
    };
  });
}
export function visualComparisons(people: VisualPerson[]) {
  return people.flatMap((a, i) => people.slice(i + 1).map(b => comparePair(a.signals, b.signals)));
}
export interface VisualEdge { id: string; from: string; to: string; label: string; confirmed: boolean }
/** Only owner-entered links. Shared topics or matching profile signals NEVER create a relationship. */
export function visualEdges(people: VisualPerson[], relationships: Relationship[], workspace?: CompanyWorkspace, companyScoped = false): VisualEdge[] {
  const ids = new Set(people.map(p => p.id));
  if (companyScoped) {
    if (!workspace || workspace.deletedAt) return [];
    const allowed = new Map(workspace.members.filter(m => m.consentStatus === "authorized" && m.mindprintId && ids.has(m.mindprintId)).map(m => [m.id, m.mindprintId!]));
    return (workspace.relationships ?? []).flatMap(r => {
      const from = allowed.get(r.fromMemberId), to = allowed.get(r.toMemberId);
      return !r.deletedAt && from && to && from !== to ? [{ id: r.id, from, to, label: r.type.replaceAll("_", " "), confirmed: r.status === "confirmed" }] : [];
    });
  }
  return relationships.flatMap(r => {
    if (!r.fromId.startsWith("p:") || !r.toId.startsWith("p:")) return [];
    const from = r.fromId.slice(2), to = r.toId.slice(2);
    return ids.has(from) && ids.has(to) && from !== to ? [{ id: r.id, from, to, label: r.type, confirmed: r.status === "confirmed" }] : [];
  });
}
export interface DecisionOption { id: string; name: string; signals: string[]; test: string }
export const DECISION_OPTIONS: DecisionOption[] = [
  { id: "summary", name: "Summary first", signals: ["comm.concise", "comm.direct"], test: "Start with a three-sentence summary. Ask whether the person wants more detail." },
  { id: "detail", name: "Evidence appendix", signals: ["comm.detailed", "comm.data", "trust.evidence"], test: "Pair the main recommendation with an optional evidence appendix. Check which details help the decision." },
  { id: "pilot", name: "Small pilot", signals: ["proof.pilot", "risk.experimental"], test: "Agree one bounded experiment, an owner and a stopping condition before a larger commitment." },
  { id: "demo", name: "Worked example", signals: ["proof.demo", "comm.concrete"], test: "Walk through one concrete example and ask the person to explain the next step in their own words." },
  { id: "options", name: "Options memo", signals: ["think.strategic", "think.analytical", "decision.options"], test: "Write the options, assumptions and trade-offs on one page. Confirm who actually owns the decision." },
  { id: "checklist", name: "Action checklist", signals: ["think.operational", "exec.process", "exec.focus"], test: "Agree the next action, owner, acceptance criteria and due date. Review one real handoff." },
  { id: "context", name: "Shared context", signals: ["trust.context", "trust.rapport", "comm.story"], test: "Establish the shared problem and relevant context, then ask what you have misunderstood." },
  { id: "codesign", name: "Co-design session", signals: ["think.people", "comm.collective", "lead.team"], test: "Invite each participant to propose a contribution and concern; do not assign responsibilities from a profile." },
];
export interface DecisionSide { team: { name: string; id: string } | null; score: number | null }
export interface DecisionMatch { id: string; home: DecisionSide; away: DecisionSide; winner?: "home" | "away"; badge: string }
export interface DecisionRound { name: string; matches: DecisionMatch[] }
export type DecisionPicks = Record<string, string>;
export function buildDecisionRounds(people: VisualPerson[], picks: DecisionPicks): DecisionRound[] {
  const candidates: DecisionSide[] = DECISION_OPTIONS.map(option => {
    const count = people.reduce((n, person) => n + person.records.filter(e => e.signals.some(s => option.signals.includes(s))).length, 0);
    return { team: { id: option.id, name: option.name }, score: count || null };
  });
  const rounds: DecisionRound[] = [];
  let sides = candidates;
  for (let r = 0; r < 3; r++) {
    const matches: DecisionMatch[] = [];
    for (let i = 0; i < sides.length; i += 2) {
      const id = `decision-${r}-${i / 2}`, home = sides[i], away = sides[i + 1];
      const chosen = picks[id];
      const winner = home.team && away.team && chosen ? chosen === home.team.id ? "home" : chosen === away.team.id ? "away" : undefined : undefined;
      matches.push({ id, home, away, winner, badge: winner ? "Your choice" : "Choose" });
    }
    rounds.push({ name: ["Approaches", "Shortlist", "First experiment"][r], matches });
    sides = matches.map(m => m.winner ? m[m.winner] : { team: null, score: null });
  }
  return rounds;
}
/** Changing a feeder invalidates only its downstream choices, never the other branch. */
export function chooseDecision(picks: DecisionPicks, matchId: string, optionId: string): DecisionPicks {
  const match = /^decision-([0-2])-([0-3])$/.exec(matchId);
  if (!match || !DECISION_OPTIONS.some(x => x.id === optionId)) return picks;
  if (picks[matchId] === optionId) return picks;
  const next = { ...picks, [matchId]: optionId };
  let column = Number(match[1]), index = Number(match[2]);
  while (column < 2) { column++; index = Math.floor(index / 2); delete next[`decision-${column}-${index}`]; }
  return next;
}
/** Export intentionally excludes excerpts, source URLs, saved notes, consent data and private company metadata. */
export function visualSummary(people: VisualPerson[]) {
  return {
    schema: "mindprint.visual-summary.v1",
    notice: "Evidence-backed observations, not personality diagnoses, competence or compatibility ratings. Share only with permission. Private source material is excluded.",
    people: people.map(p => ({ name: p.name, evidenceRecords: p.records.length, sourceDocuments: p.sourceCount,
      coverage: p.areas.map(a => ({ area: a.label, records: a.count })),
      communication: p.signals.communication.map(d => ({ dimension: `${d.left} / ${d.right}`, position: percent(d.position) })),
      evidenceTypes: { observed: p.observed, userProvided: p.provided, inferred: p.inferred },
    })),
  };
}
