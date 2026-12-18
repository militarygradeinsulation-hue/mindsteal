/**
 * Live data for the Omni View mind screens (public/gev/arc, print, lab, voice,
 * tide, mirror). Everything comes from this Mindprint's own identity-bound
 * records, cited hypotheses, model claims and the owner's learning loop.
 * Nothing here is sample data; a screen with too little shows its own notice.
 */
import type { Inference } from "./dossier";
import type { EvidenceRecord, Mindprint } from "./types";
import type { Model } from "./model";
import { factsOnlyMindprint } from "./facts-only";
import { calibration, hypothesisKey, learnedView } from "./learning";
import { learnedLines, lineOverlap, lineTerms } from "./interaction-log";
import { buildLifeTrail, type Moment } from "./life-trail";
import { chartDate } from "./date-reconstruction";
import { publishedDate } from "./trail-dating";
import { canonicalSourceUrl } from "./facts-only";
import type { TrailNote } from "./trail-notes";

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const hostOf = (u?: string) => { if (!u) return "saved record"; try { return new URL(/^https?:/i.test(u) ? u : "https://" + u).hostname.replace(/^www\./, ""); } catch { return "saved record"; } };
const quote = (t: string, n = 150) => "“" + clip(t.replace(/^[“"]|[”"]$/g, "").replace(/\s+/g, " ").trim(), n) + "”";
const pct = (p: number) => Math.round(p > 1 ? p : p * 100);
const year = (d?: string) => { const m = /^(\d{4})(?:-(\d{2}))?/.exec(d ?? ""); return m ? Number(m[1]) + (m[2] ? (Number(m[2]) - 0.5) / 12 : 0.5) : NaN; };
const cited = (mp: Mindprint): Inference[] => factsOnlyMindprint(mp).dossier?.inferences ?? [];

// ---------- 07 LAB: every cited hypothesis, its live score and its test ----------
export type LabLive = { src: string[]; h: { code: string; key: string; cat: string; short: string; claim: string; p: number; out: "yes" | "no" | null; cites: [number, string][]; test: string }[] };
export function godsEyeLab(mp: Mindprint, all: Mindprint[] = [mp]): LabLive | null {
  const inf = cited(mp).slice(0, 10);
  if (!inf.length) return null;
  const cal = calibration(all);
  const src: string[] = [];
  const srcIdx = (u: string) => { const h = hostOf(u); let i = src.indexOf(h); if (i < 0 && src.length < 9) { src.push(h); i = src.length - 1; } return i < 0 ? src.length - 1 : i; };
  const h = inf.map((f, i) => {
    const v = learnedView(f, mp, cal);
    const last = v.outcomes.filter(o => o.result !== "unclear").slice(-1)[0];
    return {
      code: "H-" + String(i + 1).padStart(2, "0"), key: v.key, cat: f.category.toUpperCase().slice(0, 24), short: clip(f.claim, 44), claim: clip(f.claim, 220), p: v.pct,
      out: last ? (last.result === "confirmed" ? "yes" as const : "no" as const) : null,
      cites: f.supporting.slice(0, 3).map(c => [srcIdx(c.sourceUrl), quote(c.text, 170)] as [number, string]),
      test: f.prediction ? "Watch for: " + clip(f.prediction, 200) : f.wouldChangeIf ? "This changes if: " + clip(f.wouldChangeIf, 200) : "Note whether this shows up in your next meeting.",
    };
  });
  return { src: src.length ? src : ["saved record"], h };
}

// ---------- 08 VOICE: talk track and line rules from cited hypotheses and the log ----------
const REGION_OF: [RegExp, string][] = [
  [/communic|language|style|vocab/i, "lang"], [/decision|strateg|planning|judg/i, "dec"], [/risk|change|caution/i, "risk"],
  [/trust|relationship|credib/i, "trust"], [/motiv|drive|goal|value|priorit|ambition/i, "drive"], [/friction|pressure|frustrat|stress/i, "fric"],
  [/history|career|learning|experience|memory/i, "mem"],
];
const regionFor = (cat: string) => REGION_OF.find(([re]) => re.test(cat))?.[1] ?? "dec";
const PARTS = ["OPEN", "PROBLEM", "OFFER", "PROOF", "RISK", "ASK"];
export type VoiceRule = { terms: string[]; need: number; region: string; sign: 1 | -1; think: string; w: number; cite: string; keys?: string[] };
export type VoiceLive = { lines: { k: string; o: { say: string; think: string; d: number; cite: string; r: [string, number][]; keys?: string[] }[] }[]; rules: VoiceRule[]; learned: number };
export function godsEyeVoice(mp: Mindprint): VoiceLive | null {
  const inf = cited(mp).slice(0, 6);
  const mind = factsOnlyMindprint(mp).dossier?.mindset;
  const rules: VoiceRule[] = [];
  const phraseRule = (p: string, region: string, sign: 1 | -1, think: string, w: number, cite: string, keys?: string[]) => {
    const terms = lineTerms(p).slice(0, 6); if (!terms.length) return;
    rules.push({ terms, need: Math.min(2, terms.length), region, sign, think: clip(think, 90), w, cite: clip(cite, 70), ...(keys ? { keys } : {}) });
  };
  for (const p of mind?.persuadedBy ?? []) phraseRule(p, "dec", 1, "That is what moves me: " + p.toLowerCase() + ".", 8, "Persuaded by · cited mindset");
  for (const p of mind?.turnedOffBy ?? []) phraseRule(p, "fric", -1, "That turns me off: " + p.toLowerCase() + ".", -10, "Turned off by · cited mindset");
  for (const p of (mind?.vocabulary ?? []).slice(0, 12)) phraseRule(p, "lang", 1, "Those are my words.", 4, "Their own vocabulary");
  for (const f of inf) phraseRule(f.claim, regionFor(f.category), 1, "That fits how I work.", 6, clip(f.category, 30) + " · " + pct(f.probability) + "%", [hypothesisKey(f)]);
  // Cited appraisals: what they approve of or reject, in their own words.
  for (const t of factsOnlyMindprint(mp).dossier?.tones ?? []) {
    if (!t.words || t.tone === "neutral") continue;
    const neg = t.stance === "disapprove" || t.stance === "dislike" || t.stance === "displeased" || t.valence < -20;
    phraseRule(t.words, neg ? "fric" : t.tone === "caution" ? "risk" : t.tone === "warmth" ? "trust" : "drive", neg ? -1 : 1,
      neg ? "I have pushed back on that before: " + t.words.toLowerCase() + "." : "I have said that myself: " + t.words.toLowerCase() + ".", neg ? -9 : 7, "Cited tone · " + t.tone + " · " + hostOf(t.sourceUrl));
  }
  const log = learnedLines(mp);
  for (const l of log.landed) phraseRule(l.text, "trust", 1, "That worked before.", 9, "Landed · logged " + l.at.slice(0, 10));
  for (const l of log.missed) phraseRule(l.text, "risk", -1, "That missed before.", -12, "Missed · logged " + l.at.slice(0, 10));
  if (!inf.length && !rules.length) return null;
  const lines = inf.map((f, i) => {
    const q = f.supporting[0], reg = regionFor(f.category), p = Math.max(.3, Math.min(.95, pct(f.probability) / 100));
    return { k: PARTS[i] ?? "PART " + (i + 1), o: [
      { say: "A standard " + (PARTS[i] ?? "point").toLowerCase() + " with nothing from their record in it.", think: "Nothing here is about me.", d: -6, cite: "No citation", r: [["lang", -1]] as [string, number][] },
      { say: clip("Built on: " + f.claim, 150), think: f.prediction ? clip(f.prediction, 110) : q ? quote(q.text, 100) : "That sounds like how I work.", d: Math.round(4 + p * 12), cite: "H-" + String(i + 1).padStart(2, "0") + " · " + Math.round(p * 100) + "%" + (q ? " · " + hostOf(q.sourceUrl) : ""), r: [["lang", 1], [reg, 1], ["dec", 1]] as [string, number][], keys: [hypothesisKey(f)] },
    ] };
  });
  return { lines, rules: rules.slice(0, 80), learned: log.landed.length + log.missed.length };
}

// ---------- 05 PRINT and 10 MIRROR: communication traits from cited language ----------
const DIM_TEXT: Record<string, { l: string; r: string; title: [string, string]; wants: [string, string]; fix: [string, string] }> = {
  directness: { l: "DIRECT", r: "DIPLOMATIC", title: ["Says the hard thing first", "Softens before the point"], wants: ["The point in the first sentence.", "A warm lead-in, then the point."], fix: ["Move your last sentence to the top. Cut the warm-up.", "Open with context and respect before the ask."] },
  length: { l: "CONCISE", r: "DETAILED", title: ["Short is respect", "Wants the full picture"], wants: ["A few short lines.", "Context, steps and detail."], fix: ["Cut to five lines. Put detail in an attachment.", "Add the steps and the reasoning behind your ask."] },
  register: { l: "CHATTY", r: "FORMAL", title: ["Talks plainly", "Keeps it formal"], wants: ["Plain, everyday words.", "Formal, careful wording."], fix: ["Swap jargon for the plain words they use.", "Tighten the tone. Drop slang and jokes."] },
  mode: { l: "STORY", r: "DATA", title: ["Moved by stories", "Moved by numbers"], wants: ["A real example or story.", "The number, in their units."], fix: ["Lead with one real example, then the figure.", "Open with one number they already track."] },
  level: { l: "ABSTRACT", r: "CONCRETE", title: ["Thinks in big ideas", "Thinks in specifics"], wants: ["The big idea and where it goes.", "One specific place, team or step."], fix: ["Name the bigger idea before the details.", "Name the exact team, site or step first."] },
  stance: { l: "EXPLORING", r: "DECISIVE", title: ["Likes to explore options", "Decides fast"], wants: ["Options to think through.", "One clear ask with a date."], fix: ["Offer two or three options to discuss.", "End with one ask and a start date."] },
  voice: { l: "I", r: "WE", title: ["Speaks for themselves", "Credits the team"], wants: ["Their own role and view.", "Credit to the team."], fix: ["Speak to their own role and goals.", "Write the result as their team's win."] },
};
export type TraitLive = { l: string; r: string; v: number; known: boolean; title: string; say: string; avoid: string; ht: string; hears: string; fix: string; yt: string; q: [string, string][]; cite: string };
function traits(model: Model, mp?: Mindprint): TraitLive[] {
  const tones = mp ? (factsOnlyMindprint(mp).dossier?.tones ?? []).filter(t => t.tone !== "neutral") : [];
  const dom = tones.length >= 3 ? Math.round(tones.reduce((n, t) => n + t.dominance, 0) / tones.length) : null;
  return model.spectrum.map(d => {
    const t = DIM_TEXT[d.key] ?? { l: d.left.toUpperCase(), r: d.right.toUpperCase(), title: [d.left, d.right], wants: [d.left, d.right], fix: [d.left, d.right] };
    const ev = d.claim.evidence, known = ev.length + d.claim.contradicting.length > 0, side = d.position >= 50 ? 1 : 0;
    const q = ev.slice(0, 3).map(e => [quote(e.rawExcerpt, 150), (e.sourceName + " · " + (e.date ?? "").slice(0, 4)).toUpperCase()] as [string, string]);
    return {
      l: t.l, r: t.r, v: d.position, known, title: known ? t.title[side] : "Not enough cited language yet",
      say: t.fix[side], avoid: t.fix[1 - side], ht: t.wants[side], yt: t.wants[1 - side],
      hears: (known ? "A mismatch here reads as not listening to how they talk." : "No cited records for this trait yet.") + (d.key === "stance" && dom !== null ? " Their public tone reads " + (dom >= 60 ? "in control" : dom <= 40 ? "deferring" : "balanced") + " (" + dom + " of 100 across " + tones.length + " cited quotes)." : ""),
      fix: t.fix[side], q: q.length ? q : [["No cited quote for this trait yet.", "ADD SOURCES OR RUN AUTO RESEARCH"]],
      cite: ev[0] ? quote(ev[0].rawExcerpt, 90) + " · " + ev[0].sourceName : "No citation yet",
    };
  });
}
export type PrintLive = { dims: TraitLive[]; trust: [string, number][]; calib: { conf: number; total: number } };
export function godsEyePrint(mp: Mindprint, model: Model): PrintLive | null {
  const dims = traits(model, mp);
  if (!dims.some(d => d.known)) return null;
  const decided = (mp.predictionOutcomes ?? []).filter(o => o.result !== "unclear");
  return { dims, trust: model.trust.filter(t => t.strength > 0).slice(0, 5).map(t => [t.label.toUpperCase().slice(0, 18), Math.round(t.strength)]), calib: { conf: decided.filter(o => o.result === "confirmed").length, total: decided.length } };
}
export type MirrorLive = { dims: TraitLive[] };
export function godsEyeMirror(model: Model, mp?: Mindprint): MirrorLive | null {
  const dims = traits(model, mp);
  return dims.some(d => d.known) ? { dims } : null;
}

// ---------- 09 TIDE: tone of dated public words, per year ----------
const TONES: { id: string; re: RegExp }[] = [
  { id: "pride", re: /\b(?:proud|record|grew|growth|won|win|wins|achiev\w*|milestone|best|launched|hit|exceeded|award\w*)\b/i },
  { id: "drive", re: /\b(?:goal|target|next|push\w*|faster|scale|build\w*|ambitio\w*|focus\w*|improv\w*|deliver\w*|must)\b/i },
  { id: "warm", re: /\b(?:thank\w*|grateful|team|credit\w*|together|people|mentor\w*|support\w*|community|honou?r\w*)\b/i },
  { id: "caution", re: /\b(?:risk\w*|careful|caution\w*|never again|slow\w*|test\w*|pilot\w*|cautious|guard\w*|avoid\w*|mistake\w*)\b/i },
  { id: "frus", re: /\b(?:frustrat\w*|waste\w*|stopped|problem\w*|broken|fail\w*|annoy\w*|tired of|no one|nobody|backwards)\b/i },
];
const TONE_NAME: Record<string, string> = { pride: "pride", drive: "drive", warm: "warmth", caution: "caution", frus: "frustration" };
export type TideQuote = { y: number; c: number; i: number; t: string; s: string; why: string; use: string; v: number; a: number; d: number; ai: boolean };
export type TideLive = { y0: number; y1: number; basis: "appraisal" | "keywords"; /** No quote has a date: only the mood map can be drawn. */ undated?: boolean; q: TideQuote[]; th: { label: string; w: Record<string, number>; p: string; verdict: string }[] };
const TONE_INDEX: Record<string, number> = { pride: 0, drive: 1, warmth: 2, caution: 3, frustration: 4 };
const TONE_USE: Record<string, string> = { pride: "Name a result with its number. Praise lands as a figure.", drive: "Show the next step and the number it moves.", warm: "Give credit to their people in your plan.", caution: "Show the way back before they ask for it.", frus: "Avoid this in your message. It is what wastes their time." };
// Rough placement for keyword-only reads, labelled as estimates on the screen.
const KEYWORD_VAD: Record<string, [number, number, number]> = { pride: [60, 60, 65], drive: [40, 75, 70], warm: [55, 35, 50], caution: [-20, 45, 60], frus: [-60, 75, 55] };
const STANCE_TEXT: Record<string, string> = { pleased: "pleased about", displeased: "displeased about", approve: "approving of", disapprove: "disapproving of", like: "liking", dislike: "disliking", none: "about" };

/** Published dates only: a date the page states about itself, never a capture date. */
function publishedYears(mp: Mindprint, now: Date): (url?: string) => number {
  const byUrl = new Map<string, number>();
  for (const s of mp.sources ?? []) {
    if (!s.url) continue;
    const p = publishedDate(s), y = year(p?.date);
    if (Number.isFinite(y) && y <= now.getFullYear() + 1) byUrl.set(canonicalSourceUrl(s.url), y);
  }
  return (url?: string) => (url ? byUrl.get(canonicalSourceUrl(url)) ?? NaN : NaN);
}

/** Year for a quote: the page's own publication date, else the Life Trail
 * record that holds the same words (role-matched or stated dates). */
function quoteYears(fm: Mindprint, now: Date) {
  const published = publishedYears(fm, now);
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  let moments: { text: string; y: number }[] | null = null;
  const trail = () => moments ??= buildLifeTrail(fm, []).map(m => ({ text: norm(m.title + " " + m.detail), y: year(chartDate(m)) }))
    .filter(m => Number.isFinite(m.y) && m.y <= now.getFullYear() + 1 && m.text.length >= 20);
  return (url: string | undefined, text: string) => {
    const y = published(url); if (Number.isFinite(y)) return y;
    const key = norm(text).slice(0, 60); if (key.length < 20) return NaN;
    return trail().find(m => m.text.includes(key))?.y ?? NaN;
  };
}

export function godsEyeTide(mp: Mindprint, now = new Date()): TideLive | null {
  const fm = factsOnlyMindprint(mp), when = quoteYears(fm, now);
  const undated: TideQuote[] = [];
  const out: TideQuote[] = [], seen = new Set<string>();
  // 1. Cited appraisals from Rebuild analysis: tone, valence, arousal, dominance, target, stance.
  for (const t of fm.dossier?.tones ?? []) {
    const y = when(t.sourceUrl, t.text), c = TONE_INDEX[t.tone];
    if (c === undefined) continue;
    const key = t.text.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
    const id = TONES[c].id;
    (Number.isFinite(y) ? out : undated).push({ y, c, i: Math.max(0.35, Math.min(1, t.arousal / 100)), t: quote(t.text, 180), s: (hostOf(t.sourceUrl) + " · " + (Number.isFinite(y) ? Math.floor(y) : "undated")).toUpperCase(),
      why: "“" + t.words + "” carries " + TONE_NAME[id] + (t.target !== "none" ? ", " + STANCE_TEXT[t.stance] + " " + (t.target === "self" ? "their own work" : (t.target === "event" ? "an event" : "a " + t.target)) : "") + ". Valence " + (t.valence > 0 ? "+" : "") + t.valence + ", arousal " + t.arousal + ", in control " + t.dominance + " of 100.",
      use: TONE_USE[id] ?? "", v: t.valence, a: t.arousal, d: t.dominance, ai: true });
  }
  const ai = out.length + undated.length >= 3;
  // 2. Without enough appraisals, fall back to tone words, clearly marked as estimates.
  if (!ai) {
    out.length = 0; undated.length = 0; seen.clear();
    for (const e of fm.evidence) {
      const y = when(e.sourceUrl, e.rawExcerpt);
      const text = e.rawExcerpt.replace(/\s+/g, " ").trim(); if (text.length < 20 || seen.has(text)) continue;
      const hits = TONES.map((t, c) => ({ c, n: (text.match(new RegExp(t.re.source, "gi")) ?? []).length })).filter(h => h.n > 0).sort((a, b) => b.n - a.n);
      if (!hits.length) continue; seen.add(text);
      const c = hits[0].c, id = TONES[c].id, vad = KEYWORD_VAD[id];
      (Number.isFinite(y) ? out : undated).push({ y, c, i: Math.min(1, 0.45 + hits[0].n * 0.15 + (e.confidence ?? 0.5) * 0.2), t: quote(text, 180), s: (e.sourceName + " · " + (Number.isFinite(y) ? Math.floor(y) : "undated")).toUpperCase(),
        why: "Tone words in this quote suggest " + TONE_NAME[id] + ". Estimated from words only; run Rebuild analysis for a cited appraisal.", use: TONE_USE[id] ?? "", v: vad[0], a: vad[1], d: vad[2], ai: false });
    }
  }
  // Fewer than three dated quotes: still show the mood map (valence × arousal
  // needs no dates), marked as undated so no timeline is drawn.
  const mapOnly = out.length < 3;
  if (mapOnly && out.length + undated.length < 3) return null;
  out.sort((a, b) => a.y - b.y);
  const q = mapOnly ? [...out, ...undated].slice(0, 30) : out.slice(-30);
  const nowYear = now.getFullYear();
  const y0 = mapOnly ? nowYear - 4 : Math.floor(q[0].y), y1 = mapOnly ? nowYear : Math.max(Math.floor(q[q.length - 1].y), y0 + 4);
  const recent = mapOnly ? q : q.filter(x => x.y >= y1 - 3);
  const share = (ids: string[]) => recent.filter(x => ids.includes(TONES[x.c].id)).length;
  const verdict = (ids: string[], good: boolean) => { const n = share(ids), names = ids.map(i => TONE_NAME[i]).join(" and "); return n ? (good ? "Rides " : "Hits ") + names + ": " + n + " of their " + recent.length + " recent dated quotes carry it." : "Few recent quotes carry " + names + ". No clear wave here."; };
  return { y0, y1, basis: ai ? "appraisal" : "keywords", ...(mapOnly ? { undated: true } : {}), q, th: [
    { label: "A result with a number", w: { pride: 1, drive: 1 }, p: share(["pride", "drive"]) ? "LIKELY TO LAND" : "NO CLEAR WAVE", verdict: verdict(["pride", "drive"], true) },
    { label: "A big change all at once", w: { caution: -1, frus: -1 }, p: share(["caution", "frus"]) ? "LIKELY TO FAIL" : "NO CLEAR WAVE", verdict: verdict(["caution", "frus"], false) },
    { label: "An in-person start", w: { warm: 1, caution: 1 }, p: share(["warm"]) ? "LIKELY TO LAND" : "NO CLEAR WAVE", verdict: verdict(["warm", "caution"], true) },
    { label: "A long deck or pitch", w: { frus: -1 }, p: share(["frus"]) ? "LIKELY TO FAIL" : "NO CLEAR WAVE", verdict: verdict(["frus"], false) },
  ] };
}

// ---------- 04 ARC: dated life trail as a spiral ----------
const ERA_COL = ["#b9a2ff", "#36dcff", "#4be3a0", "#ffb300", "#ff9a8f", "#9cc4d4"];
export type ArcLive = { y0: number; y1: number; rec: { y: number; c: string; code: string; t: string; s: string; conf: number; r: string }[]; eras: { a: number; b: number; name: string; span: string; col: string; line: string }[]; thr: [number, number][] };
export function godsEyeArc(mp: Mindprint, notes: TrailNote[] = [], now = new Date()): ArcLive | null {
  const moments = buildLifeTrail(mp, notes).filter((m: Moment) => m.origin !== "Private entry");
  const placed = moments.map(m => ({ m, y: year(chartDate(m)) })).filter(x => Number.isFinite(x.y) && x.y <= now.getFullYear() + 1).sort((a, b) => a.y - b.y).slice(-40);
  if (placed.length < 3) return null;
  const cat = (m: Moment) => m.kind === "Career" || m.kind === "Education" ? "mem" : m.kind === "Decision" ? "dec" : m.kind === "Work" ? "think" : "lead";
  const rec = placed.map((x, i) => ({ y: x.y, c: cat(x.m), code: (x.m.kind || "REC").slice(0, 3).toUpperCase() + "-" + String(i + 1).padStart(2, "0"), t: clip(x.m.detail && x.m.detail !== x.m.title ? x.m.title + ": " + x.m.detail : x.m.title, 200), s: clip(x.m.source || "Saved record", 60), conf: x.m.dateResolution?.kind === "conflict" ? 50 : 90, r: x.m.dateResolution ? "Dated by " + (x.m.dateResolution.kind === "said-on" ? "the page's own publication date" : x.m.dateResolution.kind.replace(/-/g, " ")) + "." : "Dated in the saved record." }));
  const y0 = Math.floor(rec[0].y), y1 = Math.max(Math.ceil(rec[rec.length - 1].y), y0 + 4);
  const roles = rec.filter(r => r.c === "mem");
  const eras: ArcLive["eras"] = [];
  roles.forEach((r, i) => { const a = Math.floor(r.y), b = i + 1 < roles.length ? Math.max(a, Math.floor(roles[i + 1].y) - 1) : y1; if (eras.length && eras[eras.length - 1].a === a) return; eras.push({ a, b, name: clip(r.t.split(":")[0], 34), span: a + (b > a ? " – " + (b >= y1 ? "NOW" : b) : ""), col: ERA_COL[eras.length % ERA_COL.length], line: clip(r.t, 90) }); });
  if (!eras.length) eras.push({ a: y0, b: y1, name: "Recorded years", span: y0 + " – " + y1, col: ERA_COL[1], line: "Dated records from saved sources." });
  const thr: [number, number][] = [];
  for (let i = 0; i < rec.length && thr.length < 8; i++) for (let j = i + 1; j < rec.length && thr.length < 8; j++)
    if (rec[j].y - rec[i].y >= 3 && rec[i].c !== "mem" && rec[j].c !== "mem" && lineOverlap(rec[i].t, rec[j].t) >= 0.5) thr.push([i, j]);
  return { y0, y1, rec, eras: eras.slice(-6), thr };
}

/** Records with a source, for counts on the Omni View bar. */
export const evidenceWithDates = (ev: EvidenceRecord[]) => ev.filter(e => Number.isFinite(year(e.date))).length;
