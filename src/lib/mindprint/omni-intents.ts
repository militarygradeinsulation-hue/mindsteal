/**
 * One View: turn a chat message into actions on the Omni View screens.
 *
 * Pure and deterministic, so the same message always lights the same screens.
 * "talk" mode treats the message as a line said to the person (Voice tests it,
 * long drafts go to Mirror). "ask" mode treats it as a question about them and
 * only tests a line when one is quoted or introduced with "test"/"what if I say".
 */
import { lineTerms } from "./interaction-log";
import type { ArcLive, LabLive, PrintLive, TideLive } from "./godseye-mind";

export type OmniScreen = "lock" | "brain" | "rehearse" | "arc" | "print" | "lab" | "voice" | "tide" | "mirror";
export type OmniMode = "ask" | "talk";
export type OmniAction = { screen: OmniScreen; label: string; cmd?: Record<string, unknown> };
export type OmniRoute = { actions: OmniAction[]; outcome?: "landed" | "missed" };
export type OmniContext = { lab: LabLive | null; tide: TideLive | null; arc: ArcLive | null; print: PrintLive | null };

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** The line to test: a quoted span, or what follows "test:", "try", "what if I say". */
export function quotedLine(text: string): string | null {
  const q = /["“]([^"”]{6,600})["”]/.exec(text);
  if (q) return q[1].trim();
  const p = /^(?:test|try|say|what if i (?:say|said|tell (?:them|him|her))|how (?:would|will) (?:they|he|she) (?:react|respond) to)\s*:?\s+(.{6,600})$/i.exec(text.trim());
  return p ? p[1].trim().replace(/[?]$/, "") : null;
}
/** A draft to read in Mirror: "draft:" / "email:" prefix, or a long message in talk mode. */
export function draftText(text: string, mode: OmniMode): string | null {
  const p = /^(?:draft|email|message|post|reply)\s*:\s*([\s\S]{20,4000})$/i.exec(text.trim());
  if (p) return p[1].trim();
  return mode === "talk" && words(text) >= 25 ? text.trim() : null;
}

export function outcomeOf(text: string): "landed" | "missed" | undefined {
  const t = text.toLowerCase();
  if (/\b(?:didn'?t|did not) (?:work|land)|\bmissed\b|fell flat|\bsaid no\b|pushed back|turned (?:it|us|me) down|\bwent badly\b/.test(t)) return "missed";
  if (/\b(?:it|that|this) (?:landed|worked)\b|\blanded\b|\bthey (?:said yes|agreed|loved it|bought|signed)\b|\bsaid yes\b|\bwent well\b/.test(t)) return "landed";
  return undefined;
}

const near = (a: string, b: string) => { const [s, l] = a.length <= b.length ? [a, b] : [b, a]; return s.length >= 4 && (l.startsWith(s) || (s.length >= 6 && l.slice(0, 6) === s.slice(0, 6))); };
/** Best cited hypothesis for a text: most shared key words with its claim. */
export function bestHypothesis(text: string, lab: LabLive | null): LabLive["h"][number] | null {
  if (!lab?.h.length) return null;
  const T = new Set(lineTerms(text));
  if (!T.size) return null;
  let best: LabLive["h"][number] | null = null, score = 0;
  for (const h of lab.h) {
    const s = lineTerms(h.claim + " " + h.cat).filter(w => T.has(w) || [...T].some(t => near(t, w))).length;
    if (s > score) { score = s; best = h; }
  }
  return score >= 1 ? best : null;
}

export const THEMES: [RegExp, number][] = [
  [/\b(?:rollouts?|roll(?:ing)? (?:\w+ )?out|all at once|every (?:site|branch|location|team)|overhaul|big change|transform\w*|company-wide|network-wide|everything)\b/i, 1],
  [/\b(?:deck|slides|pitch deck|presentation|long email|proposal)\b/i, 3],
  [/\b(?:in person|visit|on site|onsite|coffee|meet up|kick ?off|first day|start date)\b/i, 2],
  [/(?:\$\s?\d|\d\s?%|\b(?:number|result|roi|cost|saving|savings|revenue|margin|metric|kpi)s?\b)/i, 0],
];
export const TRAITS: [RegExp, number][] = [
  [/\b(?:direct|blunt|diplomatic|soften|tactful)\b/i, 0], [/\b(?:concise|short|brief|long|detail(?:ed|s)?|length)\b/i, 1],
  [/\b(?:formal|casual|chatty|tone of voice|register)\b/i, 2], [/\b(?:data|numbers|story|stories|anecdote)\b/i, 3],
  [/\b(?:concrete|specific|abstract|vision|big picture)\b/i, 4], [/\b(?:decisive|decide[sd]?|decisions?|explore|options)\b/i, 5],
  [/\b(?:team|credit|collective|individual)\b/i, 6],
];

export function routeOmni(text: string, mode: OmniMode, ctx: OmniContext): OmniRoute {
  const actions: OmniAction[] = [];
  const add = (a: OmniAction) => { if (!actions.some(x => x.screen === a.screen)) actions.push(a); };
  const t = text.trim();
  if (!t) return { actions };
  const outcome = outcomeOf(t);
  if (outcome) add({ screen: "lab", label: "Learning loop: last line marked " + outcome });

  const draft = draftText(t, mode);
  const line = mode === "talk" && !outcome ? (draft ? null : t) : quotedLine(t);
  if (line) add({ screen: "voice", label: "Voice: testing “" + clip(line, 60) + "”", cmd: { kind: "voice-test", text: line } });
  if (draft) add({ screen: "mirror", label: "Mirror: reading your draft", cmd: { kind: "mirror-read", text: draft } });
  if (draft && !line) add({ screen: "voice", label: "Voice: testing the opening line", cmd: { kind: "voice-test", text: draft.split(/(?<=[.!?])\s+/)[0] } });

  const h = bestHypothesis(line ?? draft ?? t, ctx.lab);
  if (h && !actions.some(a => a.screen === "lab")) add({ screen: "lab", label: "Lab: " + h.code + " · " + clip(h.short, 50), cmd: { kind: "lab-select", key: h.key } });

  const theme = THEMES.find(([re]) => re.test(t));
  if (theme && ctx.tide) add({ screen: "tide", label: "Tide: " + ctx.tide.th[theme[1]].label.toLowerCase(), cmd: { kind: "tide-theme", i: theme[1] } });
  else if (/\b(?:tone|mood|feel|feels|feeling|emotion\w*|frustrat\w*|proud|caution\w*)\b/i.test(t) && ctx.tide) add({ screen: "tide", label: "Tide: mood map", cmd: { kind: "tide-map" } });

  const yr = /\b(19[5-9]\d|20\d\d)\b/.exec(t);
  if (yr) {
    const y = Number(yr[1]);
    if (ctx.arc && y >= ctx.arc.y0 && y <= ctx.arc.y1) add({ screen: "arc", label: "Arc: " + y, cmd: { kind: "arc-year", year: y } });
    if (ctx.tide && y >= ctx.tide.y0 && y <= ctx.tide.y1 && !actions.some(a => a.screen === "tide")) add({ screen: "tide", label: "Tide: " + y, cmd: { kind: "tide-year", year: y } });
  } else if (/\b(?:career|history|background|over time|journey|path|grew up|used to)\b/i.test(t) && ctx.arc) add({ screen: "arc", label: "Arc: life arc", cmd: { kind: "arc-play" } });

  const trait = TRAITS.find(([re]) => re.test(t));
  if (trait && ctx.print?.dims[trait[1]]) add({ screen: "print", label: "Print: " + ctx.print.dims[trait[1]].l.toLowerCase() + " / " + ctx.print.dims[trait[1]].r.toLowerCase(), cmd: { kind: "print-dim", i: trait[1] } });

  if (/\b(?:meeting|call|pitch|talk track|rehears\w*|prep|agenda|demo)\b/i.test(t)) add({ screen: "rehearse", label: "Rehearse: talk track" });
  if (/\b(?:who is|identity|sources?|evidence|verified|namesake|real person|same person)\b/i.test(t)) add({ screen: "lock", label: "Lock: identity evidence" });
  if (/\b(?:think\w*|decid\w*|decision\w*|believ\w*|motivat\w*|values?|mind|brain|driven by)\b/i.test(t)) add({ screen: "brain", label: "Brain: how they think" });
  return { actions, outcome };
}

/** Answers light screens too: the hypothesis, trait and wave the reply leans on. */
export function routeAnswer(text: string, ctx: OmniContext): OmniAction[] {
  const out: OmniAction[] = [];
  const h = bestHypothesis(text, ctx.lab);
  if (h) out.push({ screen: "lab", label: "Answer leans on " + h.code, cmd: { kind: "lab-select", key: h.key } });
  const trait = TRAITS.find(([re]) => re.test(text));
  if (trait && ctx.print?.dims[trait[1]]) out.push({ screen: "print", label: "Answer touches " + ctx.print.dims[trait[1]].l.toLowerCase() + " / " + ctx.print.dims[trait[1]].r.toLowerCase(), cmd: { kind: "print-dim", i: trait[1] } });
  return out;
}
