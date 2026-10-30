import type { CompanyWorkspace, Mindprint } from "./types";
import { buildModel, type Claim, type Model } from "./model";

export const SCENARIOS = {
  strategy: { label: "Strategy", question: "Which problem and time horizon are we committing to?", artifact: "One-page options brief: objective, assumptions, alternatives, trade-offs and evidence", measure: "Check whether both people can restate the chosen direction and rejected alternatives", evaluate: "Compare strategic fit, customer consequences and operational constraints", deliver: "Run a bounded experiment before committing the wider roadmap" },
  handoff: { label: "Operations handoff", question: "Who accepts the handoff and what counts as ready?", artifact: "Handoff sheet: inputs, owner, acceptance criteria, dependencies and exception path", measure: "Track clarification loops, rejected handoffs and unresolved dependencies", evaluate: "Walk through one real work item and its failure cases", deliver: "Complete one handoff with explicit acceptance and an exception log" },
  pitch: { label: "Client pitch", question: "What decision does the client need to make, and what proof is authorized to share?", artifact: "Pitch brief: client problem, attributable proof, example, objections and requested next step", measure: "Ask the client to restate value, remaining doubts and the next decision", evaluate: "Test the story against the evidence; remove unsupported promises", deliver: "Rehearse the opening and proof sequence, then collect client questions" },
  launch: { label: "Product launch", question: "Who can approve readiness, pause launch and own customer response?", artifact: "Launch brief: scope, readiness checks, owners, dependencies, rollback and customer communications", measure: "Review acceptance checks, unresolved blockers and customer feedback against agreed criteria", evaluate: "Review readiness evidence, dependencies and rollback conditions", deliver: "Launch within agreed scope with a named incident and feedback owner" },
  decision: { label: "High-stakes decision", question: "Who has final decision rights, and which conditions require reconsideration?", artifact: "Decision memo: options, source evidence, uncertainty, downside, reversibility and decision owner", measure: "Revisit assumptions and downside triggers at an agreed review date", evaluate: "Separate facts from assumptions; invite a counterargument and check reversibility", deliver: "Record the decision rationale, limits and stop conditions before execution" },
  disagreement: { label: "Resolving disagreement", question: "What observation would change each person's view?", artifact: "Disagreement brief: shared problem, each position, supporting evidence, uncertainties and a joint test", measure: "Check whether each can accurately explain the other view and agree on a test", evaluate: "Restate each position fairly and distinguish disputed facts from different priorities", deliver: "Run the smallest mutually accepted test; record unresolved questions without forcing agreement" },
} as const;
export type Scenario = keyof typeof SCENARIOS;
export type SignalGroup = "thinking" | "decision" | "trust" | "proof" | "leadership" | "priorities";
export interface PersonSignals { mp: Mindprint; model: Model; groups: Record<SignalGroup, Claim[]>; communication: Model["spectrum"]; }
export const hasSupport = (c: Claim) => c.evidence.some(e => !!e.rawExcerpt?.trim() && !!e.sourceName?.trim());
export function extractCollaborationSignals(mp: Mindprint): PersonSignals {
  const model = buildModel(mp);
  const supported = (claims: Claim[]) => claims.filter(hasSupport).map(c => ({ ...c, evidence: c.evidence.filter(e => !!e.rawExcerpt?.trim() && !!e.sourceName?.trim()) }));
  return { mp, model, groups: {
    thinking: supported(model.thinking.map(x => x.claim)),
    decision: supported(model.decisionFlow.flatMap(x => x.claim ? [x.claim] : [])),
    trust: supported(model.trust.map(x => x.claim)), proof: supported(model.proof.map(x => x.claim)),
    leadership: supported(model.leadership.map(x => x.claim)), priorities: supported(model.priorities),
  }, communication: model.spectrum.filter(d => hasSupport(d.claim)) };
}
export interface PairComparison {
  id: string; a: PersonSignals; b: PersonSignals;
  shared: { group: SignalGroup; a: Claim; b: Claim }[];
  differing: { group: SignalGroup; a: Claim[]; b: Claim[] }[];
  contrasts: { key: string; a: Model["spectrum"][number]; b: Model["spectrum"][number] }[];
  complementary: { a: Claim; b: Claim }[];
  watchItems: { text: string; claims: Claim[] }[];
}
export function comparePair(a: PersonSignals, b: PersonSignals): PairComparison {
  const groups = Object.keys(a.groups) as SignalGroup[];
  const shared = groups.flatMap(group => a.groups[group].flatMap(c => {
    const match = b.groups[group].find(x => x.key === c.key);
    return match ? [{ group, a: c, b: match }] : [];
  }));
  const differing = groups.map(group => ({ group, a: a.groups[group].filter(c => !b.groups[group].some(x => x.key === c.key)), b: b.groups[group].filter(c => !a.groups[group].some(x => x.key === c.key)) }));
  const contrasts = a.communication.flatMap(x => {
    const y = b.communication.find(d => d.key === x.key);
    return y && ((x.position < 45 && y.position > 55) || (y.position < 45 && x.position > 55)) ? [{ key: x.key, a: x, b: y }] : [];
  });
  const complements = [["think.strategic", "think.operational"], ["think.systems", "think.people"], ["think.pattern", "think.detail"], ["think.conceptual", "think.analytical"]];
  const complementary = complements.flatMap(([x, y]) => {
    const left = a.groups.thinking.find(c => c.key === x) ?? a.groups.thinking.find(c => c.key === y);
    const right = left ? b.groups.thinking.find(c => c.key === (left.key === x ? y : x)) : undefined;
    return left && right ? [{ a: left, b: right }] : [];
  });
  const watchItems = contrasts.map(c => ({ text: `If ${c.a.left.toLowerCase()} versus ${c.a.right.toLowerCase()} emphasis affects this task, ask each person for their preferred briefing format. Different sampled positions do not predict conflict. Agree a summary plus optional evidence appendix and check understanding.`, claims: [c.a.claim, c.b.claim] }));
  for (const person of [a, b]) {
    const mixed = [...Object.values(person.groups).flat(), ...person.communication.map(d => d.claim)].filter(c => c.contradicting.length > 0);
    if (mixed.length) watchItems.push({ text: `If ${person.mp.subject.name}'s sampled emphasis varies by context, validate the preference for this task rather than treating it as fixed. Ask which example best represents today's work.`, claims: mixed });
  }
  return { id: [a.mp.id, b.mp.id].sort().join("::"), a, b, shared, differing, contrasts, complementary, watchItems };
}
export function pairMatrix(people: Mindprint[]): PairComparison[] {
  const unique = [...new Map(people.map(p => [p.id, p])).values()].slice(0, 4).map(extractCollaborationSignals);
  return unique.flatMap((a, i) => unique.slice(i + 1).map(b => comparePair(a, b)));
}
/** Company context is a restriction, never an invitation to combine other vault profiles. */
export function authorizedCompanyScans(w: CompanyWorkspace | undefined, mps: Mindprint[]): Mindprint[] {
  if (!w || w.deletedAt) return [];
  const ids = new Set(w.members.filter(m => m.consentStatus === "authorized").map(m => m.mindprintId).filter(Boolean));
  return mps.filter(mp => ids.has(mp.id) && !mp.demo);
}
export function selectedScans(ids: string | undefined, available: Mindprint[]): Mindprint[] {
  const requested = ids === undefined ? available.slice(0, 2).map(p => p.id) : ids.split(",");
  return [...new Set(requested)].slice(0, 4).flatMap(id => { const mp = available.find(p => p.id === id); return mp ? [mp] : []; });
}
export function collaborationPlan(pair: PairComparison, scenario: Scenario) {
  const s = SCENARIOS[scenario];
  const contribution = (person: PersonSignals) => ({ person: person.mp.subject.name, claims: person.groups.thinking.slice(0, 3), text: person.groups.thinking.length ? `Potential contribution: based on cited observed emphasis — bring ${person.groups.thinking.slice(0, 3).map(c => c.label.toLowerCase()).join(", ")} questions to ${s.label.toLowerCase()}. Validate interest, experience and capacity; this is not a competence assessment.` : "Not enough source evidence. Ask what contribution they want to make; do not assign a role from the profile." });
  return { scenario: s, contributions: [contribution(pair.a), contribution(pair.b)], steps: [
    { step: "Idea", action: `${s.question} Draft the shared problem before proposing a solution.` },
    { step: "Evaluate", action: s.evaluate },
    { step: "Decide", action: "Name the actual decision owner, required consultees and deadline. Record unresolved assumptions and who can reopen the decision." },
    { step: "Assign", action: "Confirm owner, input, output, acceptance criteria, dependency, due date and escalation contact for every handoff. Responsibilities remain unassigned until explicitly agreed." },
    { step: "Deliver", action: s.deliver },
    { step: "Review", action: `${s.measure}. Compare with an agreed baseline; do not invent targets or attribute outcomes to personality.` },
  ], meeting: ["Agree the problem and desired decision", "Hear each person's evidence and counterargument", "Resolve decision rights and uncovered responsibilities", "Confirm handoffs, stop conditions and review date"], escalation: "If acceptance criteria fail, a dependency blocks work or a stop condition is met, notify the agreed owner with evidence, impact and options. Confirm response time and fallback authority before work starts.", questions: [s.question, "Who owns resourcing, customer communication, quality checks and review?", "Which evidence can we share, with whom?", "What would change your view, and how will we test this plan together?"] };
}
export function collaborationBrief(pair: PairComparison, scenario: Scenario): string {
  const plan = collaborationPlan(pair, scenario);
  const citations = [...Object.values(pair.a.groups).flat(), ...Object.values(pair.b.groups).flat(), ...pair.a.communication.map(c => c.claim), ...pair.b.communication.map(c => c.claim)].flatMap(c => c.evidence.map(e => `${e.sourceName} (${e.date.slice(0,10)}): “${e.rawExcerpt}” ${e.sourceUrl ?? ""}`));
  return [`# MINDPRINT / Collaboration brief`, `${pair.a.mp.subject.name} × ${pair.b.mp.subject.name} / ${plan.scenario.label}`, "Comparison only: no personal relationship, competence or compatibility is established. Share only with permission; source excerpts are excluded from this brief.", plan.scenario.artifact, ...plan.contributions.map(c => `${c.person}: ${c.text}`), ...plan.steps.map(s => `${s.step}: ${s.action}`), "Meeting agenda", ...plan.meeting, "Escalation", plan.escalation, "Validation questions", ...plan.questions, `Supporting source records available privately: ${new Set(citations).size}. Consult Why? in the owner workspace; no excerpts exported.`].join("\n\n");
}