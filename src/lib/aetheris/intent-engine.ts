/**
 * Aetheris adaptive intent standard v0.1.
 * Deterministic recognition, explicit choice, bounded action and user verification.
 * This module is application-independent: no network, AI, storage or UI dependency.
 */
export type IntentDefinition<I extends string> = {
  id: I; label: string; description: string;
  cues: readonly { pattern: RegExp; weight: number }[];
};
export type IntentResolution<I extends string> =
  | { kind: "matched"; intent: I; alternatives: I[] }
  | { kind: "choose"; alternatives: I[] };

/** Scores are routing heuristics, NOT probabilities or confidence in the user's intent. */
export function resolveIntent<I extends string>(
  objective: string, definitions: readonly IntentDefinition<I>[],
): IntentResolution<I> {
  const text = objective.trim().slice(0, 500);
  const ranked = definitions.map((definition, order) => ({
    id: definition.id, order,
    score: text ? definition.cues.reduce((sum, cue) => sum + (cue.pattern.test(text) ? cue.weight : 0), 0) : 0,
  })).sort((a, b) => b.score - a.score || a.order - b.order);
  const candidates = ranked.filter(x => x.score > 0);
  const top = candidates[0];
  if (!top) return { kind: "choose", alternatives: ranked.slice(0, 4).map(x => x.id) };
  const next = candidates[1];
  if (top.score < 3 || (next && top.score - next.score < 2))
    return { kind: "choose", alternatives: candidates.slice(0, 4).map(x => x.id) };
  return { kind: "matched", intent: top.id, alternatives: candidates.slice(1, 4).map(x => x.id) };
}

/** Only aggregate operational counts. No question, person, profile ID or source content. */
export type OutcomeMetrics = {
  started: number; verified: number; firstPass: number; revisions: number;
  correctionRequests: number; resolvedCorrections: number; correctionMs: number;
  actionRequests: number; abandoned: number;
};
export type ActiveTask = { revisions: number; correctionAt: number | null };
export type TaskSession = { metrics: OutcomeMetrics; active: ActiveTask | null };
export type TaskEvent =
  | { type: "start" | "revise" | "action" | "abandon" }
  | { type: "correction" | "verify"; now: number };
export const emptyMetrics = (): OutcomeMetrics => ({
  started: 0, verified: 0, firstPass: 0, revisions: 0, correctionRequests: 0,
  resolvedCorrections: 0, correctionMs: 0, actionRequests: 0, abandoned: 0,
});
export const emptyTaskSession = (): TaskSession => ({ metrics: emptyMetrics(), active: null });

/** Verification is a user event, never inferred from an API request or generated artifact. */
export function transitionTask(state: TaskSession, event: TaskEvent): TaskSession {
  const m = { ...state.metrics };
  const active = state.active;
  if (event.type === "start") {
    if (active) m.abandoned++;
    m.started++;
    return { metrics: m, active: { revisions: 0, correctionAt: null } };
  }
  if (!active) return state;
  switch (event.type) {
    case "revise":
      m.revisions++;
      return { metrics: m, active: { ...active, revisions: active.revisions + 1 } };
    case "action":
      m.actionRequests++;
      return { metrics: m, active };
    case "correction":
      if (active.correctionAt !== null || !Number.isFinite(event.now)) return state;
      m.correctionRequests++;
      return { metrics: m, active: { ...active, correctionAt: event.now } };
    case "verify":
      if (!Number.isFinite(event.now)) return state;
      m.verified++;
      if (!active.revisions && active.correctionAt === null) m.firstPass++;
      if (active.correctionAt !== null) {
        m.resolvedCorrections++;
        m.correctionMs += Math.max(0, event.now - active.correctionAt);
      }
      return { metrics: m, active: null };
    case "abandon":
      m.abandoned++;
      return { metrics: m, active: null };
  }
  return state;
}
export function outcomeSummary(m: OutcomeMetrics) {
  return {
    // The denominator is user-confirmed tasks, not every request.
    firstPassRate: m.verified ? Math.round(100 * m.firstPass / m.verified) : null,
    promptChurn: m.started ? Math.round(10 * m.revisions / m.started) / 10 : null,
    correctionSeconds: m.resolvedCorrections ? Math.round(m.correctionMs / m.resolvedCorrections / 1000) : null,
  };
}
