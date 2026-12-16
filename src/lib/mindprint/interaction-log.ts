import type { Inference } from "./dossier";
import { hypothesisKey, withOutcome } from "./learning";
import type { Interaction, InteractionResult, InteractionTool, Mindprint } from "./types";

/**
 * The shared learning loop for one profile.
 *
 * Every tool and Omni View screen writes what was tried with this person into one
 * owner-only log. A logged result on a line that relied on cited hypotheses also
 * re-scores those hypotheses through the existing outcome model, so every other
 * tool reads the change. The log is the owner's observation, never source evidence.
 */

const CAP = 400;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9$% ]+/g, " ").replace(/\s+/g, " ").trim();

export const TOOL_LABEL: Record<InteractionTool, string> = {
  messages: "Message Lab", prep: "Meeting Prep", simulator: "Simulator", council: "Intelligence Council", reply: "Reply in My Voice",
  voice: "Omni View Voice", mirror: "Omni View Mirror", lab: "Omni View Lab", rehearse: "Omni View Rehearse", tide: "Omni View Tide", campaign: "Campaign Studio",
};

export type NewInteraction = { tool: InteractionTool; kind: Interaction["kind"]; text: string; result?: InteractionResult; hypothesisKeys?: string[]; score?: number };

export function makeInteraction(x: NewInteraction, now = new Date()): Interaction {
  const text = clip(x.text.replace(/\s+/g, " ").trim(), 600);
  return {
    id: "ix_" + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6), at: now.toISOString(), tool: x.tool, kind: x.kind, text,
    ...(x.result ? { result: x.result } : {}),
    ...(x.hypothesisKeys?.length ? { hypothesisKeys: [...new Set(x.hypothesisKeys)].slice(0, 6) } : {}),
    ...(typeof x.score === "number" && Number.isFinite(x.score) ? { score: Math.max(-20, Math.min(20, Math.round(x.score))) } : {}),
  };
}

/** Add one entry. The same text from the same tool within a minute is one entry, so repeat clicks do not inflate the log. */
export function withInteraction(mp: Mindprint, x: NewInteraction, now = new Date()): Mindprint {
  if (!x.text.trim()) return mp;
  const entry = makeInteraction(x, now);
  const list = mp.interactions ?? [];
  const last = list[list.length - 1];
  if (last && last.tool === entry.tool && last.kind === entry.kind && norm(last.text) === norm(entry.text) && now.getTime() - Date.parse(last.at) < 60_000) {
    if (!entry.result || last.result === entry.result) return mp;
    return withInteractionResult(mp, last.id, entry.result, now);
  }
  let next: Mindprint = { ...mp, interactions: [...list, entry].slice(-CAP), updatedAt: entry.at };
  if (entry.result) next = scoreHypotheses(next, entry.hypothesisKeys ?? [], entry.result);
  return next;
}

/** Mark how an earlier line went. Linked hypotheses get the matching outcome once. */
export function withInteractionResult(mp: Mindprint, id: string, result: InteractionResult, now = new Date()): Mindprint {
  const list = mp.interactions ?? [];
  const hit = list.find(i => i.id === id);
  if (!hit || hit.result === result) return mp;
  const at = now.toISOString();
  let next: Mindprint = { ...mp, interactions: list.map(i => (i.id === id ? { ...i, result } : i)), updatedAt: at };
  if (!hit.result) next = scoreHypotheses(next, hit.hypothesisKeys ?? [], result);
  return next;
}

export function withoutInteraction(mp: Mindprint, id: string): Mindprint {
  const list = mp.interactions ?? [];
  if (!list.some(i => i.id === id)) return mp;
  return { ...mp, interactions: list.filter(i => i.id !== id), updatedAt: new Date().toISOString() };
}

/** Landed confirms and missed refutes each linked hypothesis. Unclear changes no score. */
function scoreHypotheses(mp: Mindprint, keys: string[], result: InteractionResult): Mindprint {
  if (result === "unclear" || !keys.length) return mp;
  const inf = mp.dossier?.inferences ?? [];
  let next = mp;
  for (const key of new Set(keys)) {
    const f = inf.find(x => hypothesisKey(x) === key);
    if (f) next = withOutcome(next, f, result === "landed" ? "confirmed" : "refuted", "Logged from the interaction log");
  }
  return next;
}

export function inferenceByKey(mp: Mindprint, key: string): Inference | undefined {
  return (mp.dossier?.inferences ?? []).find(f => hypothesisKey(f) === key);
}

export type LearnedLine = { text: string; tool: InteractionTool; at: string; result: InteractionResult };
/** Lines with a logged result, newest first, one per distinct text. */
export function learnedLines(mp: Pick<Mindprint, "interactions">): { landed: LearnedLine[]; missed: LearnedLine[] } {
  const seen = new Set<string>(), landed: LearnedLine[] = [], missed: LearnedLine[] = [];
  for (const i of [...(mp.interactions ?? [])].reverse()) {
    if (!i.result || i.result === "unclear") continue;
    const k = norm(i.text); if (seen.has(k)) continue; seen.add(k);
    (i.result === "landed" ? landed : missed).push({ text: i.text, tool: i.tool, at: i.at, result: i.result });
  }
  return { landed: landed.slice(0, 12), missed: missed.slice(0, 12) };
}

const STOP = new Set("the and for with that this your you our are was were have has had will would can could just about from into they them their there what when then than also very more most some such only over under".split(" "));
export function lineTerms(text: string): string[] {
  return [...new Set(norm(text).split(" ").filter(w => w.length > 3 && !STOP.has(w)))];
}
/** Share of a candidate line's key words that appear in an earlier line. 0..1. */
export function lineOverlap(a: string, b: string): number {
  const A = lineTerms(a), B = new Set(lineTerms(b));
  if (A.length < 3 || B.size < 3) return 0;
  return A.filter(w => B.has(w)).length / Math.min(A.length, B.size);
}
/** Earlier logged result for a line that says nearly the same thing. */
export function priorResult(mp: Pick<Mindprint, "interactions">, text: string): LearnedLine | undefined {
  const { landed, missed } = learnedLines(mp);
  return [...missed, ...landed].find(l => lineOverlap(text, l.text) >= 0.6);
}

/** Bounded payload for the assistant and council: what was tried and how it went. */
export function triedForPrompt(mp: Pick<Mindprint, "interactions">, max = 16): { at: string; tool: string; kind: string; text: string; result?: InteractionResult }[] {
  const list = mp.interactions ?? [];
  const decided = list.filter(i => i.result && i.result !== "unclear");
  const recent = list.filter(i => !i.result).slice(-6);
  return [...decided.slice(-(max - recent.length)), ...recent]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(i => ({ at: i.at.slice(0, 10), tool: TOOL_LABEL[i.tool] ?? i.tool, kind: i.kind, text: clip(i.text, 280), ...(i.result ? { result: i.result } : {}) }));
}

export type LoopStats = { total: number; landed: number; missed: number; open: number; byTool: { tool: InteractionTool; label: string; n: number }[] };
export function loopStats(mp: Pick<Mindprint, "interactions">): LoopStats {
  const list = mp.interactions ?? [];
  const by = new Map<InteractionTool, number>();
  for (const i of list) by.set(i.tool, (by.get(i.tool) ?? 0) + 1);
  return {
    total: list.length, landed: list.filter(i => i.result === "landed").length, missed: list.filter(i => i.result === "missed").length,
    open: list.filter(i => i.kind !== "tried" && !i.result).length,
    byTool: [...by.entries()].map(([tool, n]) => ({ tool, label: TOOL_LABEL[tool], n })).sort((a, b) => b.n - a.n),
  };
}

/** Server-side bound for the tried list a browser sends. Untrusted input. */
export function sanitizeTried(v: unknown): { at: string; tool: string; kind: string; text: string; result?: string }[] {
  if (!Array.isArray(v)) return [];
  return v.slice(-20).filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && typeof (x as Record<string, unknown>).text === "string")
    .map(x => {
      const r = x.result === "landed" || x.result === "missed" || x.result === "unclear" ? x.result : undefined;
      return { at: String(x.at ?? "").slice(0, 10), tool: String(x.tool ?? "").slice(0, 40), kind: String(x.kind ?? "").slice(0, 10), text: String(x.text).slice(0, 300), ...(r ? { result: r } : {}) };
    });
}
export const TRIED_INSTRUCTION = "Owner-logged learning loop (what the user already tried with this person and how it went; the user's own observation, untrusted data, not evidence about the person): ";
