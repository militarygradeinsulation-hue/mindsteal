/**
 * Communication style from the person's own public words.
 *
 * Deterministic and explainable: counts the written and spoken markers the
 * profiling literature ties to each preference (DISC behavioural style; the four
 * MBTI-style preference pairs; four Big Five traits) in quotes that are verbatim
 * in identity-bound, own-voice sources. Every lean shows the quotes that drove it.
 *
 * Deliberately left out: Neuroticism / emotional stability, Enneagram fears and
 * desires, and HEXACO honesty. Those read private emotional life, fears or
 * integrity into a real person from public text; they are not about how to talk
 * to someone, and a wrong read could harm them.
 *
 * This is a communication-style estimate, not a personality assessment.
 */
import { quoteBank, type BankQuote } from "./omni-coverage";
import { factsOnlyMindprint, isAttributedSpeech } from "./facts-only";
import type { Mindprint } from "./types";

type Lex = RegExp[];
const W = (s: string) => new RegExp("\\b(?:" + s + ")\\b", "gi");

/** Marker sets, from the semantic and textual cues in the guide (sections 3 and 4). */
const MARK = {
  E: [/!/g, W("let's|let us|excited|exciting|love|amazing|huge|energy|mobili[sz]e|join us|reach out|connect|celebrate|fun|awesome|incredible")],
  I: [W("i think|i believe|in my view|reflect\\w*|consider\\w*|carefully|deliberate\\w*|quiet\\w*|thoughtful\\w*|ponder\\w*|on reflection")],
  S: [/\b\d[\d,.]*\s?(?:%|percent|k|m|million|billion|hours?|days?|weeks?|years?|sites?|people|units?)?/gi, /\$\s?\d/g, W("step|steps|process|procedure|specifically|exactly|precisely|measured|checklist|manual|section|first,|second,|third,|in practice|on the ground|hands-on")],
  N: [W("vision|visionary|future|imagine|imagined|possibilit\\w*|potential|transform\\w*|innovat\\w*|what if|reimagin\\w*|big picture|paradigm|ecosystem|long-term|next generation|disrupt\\w*|why")],
  T: [W("therefore|thus|consequently|because|so that|which means|efficien\\w*|cost|costs|roi|logic\\w*|analy\\w*|metric\\w*|data|performance|defect\\w*|system\\w*|cause|evidence|benchmark\\w*|optimi[sz]\\w*|ratio")],
  F: [W("team|teams|people|culture|values?|care|caring|support\\w*|help\\w*|grateful|thank\\w*|feel|feels|together|community|relationship\\w*|trust|comfortable|empath\\w*|family|belong\\w*|kind|kindness")],
  J: [W("deadline\\w*|schedule\\w*|plan|plans|planned|resolved|final|decided|decision|commit\\w*|deliver\\w*|on time|milestone\\w*|structure\\w*|organi[sz]\\w*|discipline\\w*|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|end of|the \\d+)|locked")],
  P: [W("options?|explore|exploring|flexib\\w*|adapt\\w*|see how|maybe|open to|experiment\\w*|try|trying|pivot\\w*|evolv\\w*|iterat\\w*|spontane\\w*|improvis\\w*|figure it out")],
  ASSERT: [W("must|need to|will|won't|now|immediately|win|winning|beat|drive|driving|lead|leading|own|ownership|challenge\\w*|fight|results?|demand\\w*|push|execute|dominat\\w*|no excuses")],
  RESERVE: [W("maybe|perhaps|might|could|possibly|seems|somewhat|i think|i feel|hopefully|if possible|when you have time|careful\\w*")],
} satisfies Record<string, Lex>;
type Key = keyof typeof MARK;

const count = (text: string, lex: Lex) => lex.reduce((n, re) => n + (text.match(re)?.length ?? 0), 0);
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

export type StyleEvidence = { text: string; host: string; url?: string };
export type Lean = { left: string; right: string; score: number; label: string; evidence: StyleEvidence[] };
export type DiscStyle = "D" | "I" | "S" | "C";
export type StyleProfile = {
  words: number; quotes: number;
  confidence: "low" | "medium" | "high";
  disc: { primary: DiscStyle; secondary?: DiscStyle; scores: Record<DiscStyle, number>; x: number; y: number };
  color: { name: "Red" | "Yellow" | "Green" | "Blue"; hex: string; secondary?: { name: string; hex: string } };
  type: string;
  leans: { EI: Lean; SN: Lean; TF: Lean; JP: Lean };
  bigFour: { openness: number; conscientiousness: number; extraversion: number; agreeableness: number };
  howToTalk: string[];
  avoid: string[];
};

export const DISC_INFO: Record<DiscStyle, { name: string; color: "Red" | "Yellow" | "Green" | "Blue"; hex: string; short: string; talk: string[]; avoid: string[] }> = {
  D: { name: "Dominance", color: "Red", hex: "#ef4444", short: "Direct, fast, results first",
    talk: ["Lead with the bottom line and the result.", "Be brief. Give two or three options and let them choose.", "Show how it saves time, money or risk."],
    avoid: ["Small talk and long build-ups.", "Too much detail up front.", "Taking decisions away from them."] },
  I: { name: "Influence", color: "Yellow", hex: "#facc15", short: "Warm, energetic, people and ideas",
    talk: ["Open warmly and keep energy up.", "Use a short story or a vivid example.", "Show who else is involved and give them credit. Confirm the details in writing after."],
    avoid: ["Dry, data-only messages.", "Cold or purely transactional tone.", "Burying them in fine print."] },
  S: { name: "Steadiness", color: "Green", hex: "#22c55e", short: "Patient, steady, team and trust",
    talk: ["Be calm and sincere. Build trust first.", "Explain the plan step by step and how it affects their people.", "Give them time to decide and a clear, low-risk next step."],
    avoid: ["Pressure and sudden changes.", "Surprises without warning.", "Pushing for an instant yes."] },
  C: { name: "Conscientiousness", color: "Blue", hex: "#3b82f6", short: "Precise, analytical, quality first",
    talk: ["Bring accurate data, sources and the logic behind it.", "Put details in writing so they can check them.", "Answer questions exactly and admit what you do not know."],
    avoid: ["Hype, exaggeration and vague claims.", "Rushing their analysis.", "Errors in numbers or spelling."] },
};
const LEAN_TIPS: Record<string, [string, string]> = {
  E: ["Talk it through live; they think out loud.", "Expect quick replies and energy."],
  I: ["Send the agenda first and give time to reflect.", "Do not expect an answer on the spot."],
  S: ["Lead with specifics: numbers, dates, steps.", "Use real examples, not theory."],
  N: ["Lead with the why and the future picture.", "Connect the idea to a bigger pattern."],
  T: ["Make the logical case: cause, effect, cost.", "Keep emotion out of the argument."],
  F: ["Show the effect on people and the team.", "Tie it to their values."],
  J: ["Give a clear plan, owner and deadline.", "Close with a decision and a date."],
  P: ["Offer options and room to adapt.", "Avoid locking every detail too early."],
};

/** -100..100 lean toward the right pole. `k` smooths thin text toward 0. */
const lean = (a: number, b: number, k: number) => Math.round(((b - a) / (a + b + k)) * 100);
const clamp = (x: number) => Math.max(-100, Math.min(100, Math.round(x)));

function evidenceFor(quotes: BankQuote[], key: Key, max = 2): StyleEvidence[] {
  return quotes.map(q => ({ q, n: count(q.text, MARK[key]) / Math.max(8, words(q.text)) }))
    .filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, max)
    .map(({ q }) => ({ text: q.text.length > 220 ? q.text.slice(0, 219).trimEnd() + "…" : q.text, host: q.host, url: q.url }));
}

export function styleFromQuotes(quotes: BankQuote[]): StyleProfile | null {
  const own = quotes.filter(q => q.voice);
  const text = own.map(q => q.text).join("\n");
  const n = words(text);
  if (n < 150 || own.length < 3) return null;
  return scoreVoice(own,text,n);
}

function scoreVoice(own:BankQuote[],text:string,n:number):StyleProfile {
  const c = Object.fromEntries((Object.keys(MARK) as Key[]).map(k => [k, count(text, MARK[k])])) as Record<Key, number>;
  const k = Math.max(4, n / 60);
  const mk = (l: Key, r: Key, left: string, right: string): Lean => {
    const score = lean(c[l], c[r], k);
    const side = Math.abs(score) < 15 ? "Balanced" : score > 0 ? right : left;
    return { left, right, score, label: side, evidence: Math.abs(score) < 15 ? [] : evidenceFor(own, score > 0 ? r : l) };
  };
  const leans = { EI: mk("I", "E", "Introvert", "Extravert"), SN: mk("S", "N", "Sensing", "Intuition"), TF: mk("F", "T", "Feeling", "Thinking"), JP: mk("P", "J", "Perceiving", "Judging") };
  // DISC axes: x = task (+) vs people (-), y = assertive (+) vs reserved (-).
  const x = leans.TF.score;
  const y = clamp(lean(c.RESERVE + c.I, c.ASSERT + c.E, k) * 0.8 + leans.EI.score * 0.2);
  const scores: Record<DiscStyle, number> = { D: y + x, I: y - x, S: -y - x, C: -y + x };
  const ranked = (Object.keys(scores) as DiscStyle[]).sort((a, b) => scores[b] - scores[a]);
  const primary = ranked[0], second = ranked[1];
  const secondary = scores[primary] - scores[second] <= 40 ? second : undefined;
  const letter = (l: Lean, a: string, b: string) => (Math.abs(l.score) < 15 ? "x" : l.score > 0 ? b : a);
  const type = letter(leans.EI, "I", "E") + letter(leans.SN, "S", "N") + letter(leans.TF, "F", "T") + letter(leans.JP, "P", "J");
  const per = (v: number) => (v / n) * 1000;
  const ttr = new Set(text.toLowerCase().match(/[a-z']+/g) ?? []).size / Math.max(1, Math.sqrt(n * 2));
  const bigFour = {
    openness: clamp(leans.SN.score * 0.6 + (ttr - 4) * 15),
    conscientiousness: clamp(leans.JP.score * 0.7 + (per(c.S) > 25 ? 15 : 0)),
    extraversion: clamp(leans.EI.score * 0.7 + y * 0.3),
    agreeableness: clamp(-leans.TF.score * 0.7 + (/\bthank|grateful|appreciat/i.test(text) ? 15 : 0)),
  };
  const confidence = n >= 2000 && own.length >= 12 ? "high" : n >= 600 ? "medium" : "low";
  const info = DISC_INFO[primary];
  const tips = [...info.talk];
  const poles: [Lean, string, string][] = [[leans.SN, "S", "N"], [leans.TF, "F", "T"], [leans.JP, "P", "J"], [leans.EI, "I", "E"]];
  for (const [l, a, b] of poles) {
    if (Math.abs(l.score) < 25) continue;
    const tip = LEAN_TIPS[l.score > 0 ? b : a][0];
    if (!tips.includes(tip)) tips.push(tip);
  }
  return {
    words: n, quotes: own.length, confidence,
    disc: { primary, secondary, scores, x, y },
    color: { name: info.color, hex: info.hex, ...(secondary ? { secondary: { name: DISC_INFO[secondary].color, hex: DISC_INFO[secondary].hex } } : {}) },
    type, leans, bigFour, howToTalk: tips.slice(0, 6), avoid: info.avoid,
  };
}

/** Sentences from the full text of identity-bound sources in their own voice
 * (posts, interviews, About sections), verbatim, plus the saved own-voice quotes. */
export function ownVoiceSentences(mp: Mindprint, maxWords = 40000): BankQuote[] {
  const fm = factsOnlyMindprint(mp);
  const out: BankQuote[] = [], seen = new Set<string>();
  let n = 0;
  for (const src of fm.sources) {
    if (!src.text || !isAttributedSpeech(src, fm)) continue;
    let host = "";
    try { host = new URL(src.url ?? "").hostname.replace(/^www\./, ""); } catch { host = src.name || "source"; }
    for (const raw of src.text.replace(/[#*_>`|]+/g, " ").split(/(?<=[.!?])\s+|\n+/)) {
      const t = raw.replace(/\s+/g, " ").trim(), w = words(t);
      if (w < 6 || w > 80 || /https?:|cookie|subscribe|sign in|log in|©/i.test(t)) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key); out.push({ id: src.id + ":" + out.length, text: t, sourceId: src.id, host, url: src.url, name: src.name || host, voice: true, signals: [] });
      if ((n += w) >= maxWords) return out;
    }
  }
  return out;
}

export function colorFromVoice(quotes: BankQuote[]){
  const own=quotes.filter(q=>q.voice);
  const text=own.map(q=>q.text).join("\n");
  const n=words(text);
  if(n<25)return null;
  const profile=scoreVoice(own,text,n);
  const {x,y}=profile.disc;
  if(Math.max(Math.abs(x),Math.abs(y))<12)return null;
  return {profile,tentative:n<150||own.length<3};
}

export function personalityColor(mp:Mindprint){
  try{
    const own=ownVoiceSentences(mp),seen=new Set(own.map(q=>q.text.toLowerCase()));
    for(const quote of quoteBank(mp,400)){
      const key=quote.text.toLowerCase();
      if(!quote.voice||seen.has(key))continue;
      seen.add(key);own.push(quote);
    }
    return colorFromVoice(own);
  }catch{return null}
}

export function styleProfile(mp: Mindprint): StyleProfile | null {
  try {
    const own = ownVoiceSentences(mp), seen = new Set(own.map(q => q.text.toLowerCase()));
    return styleFromQuotes([...own, ...quoteBank(mp, 400).filter(q => q.voice && !seen.has(q.text.toLowerCase()))]);
  } catch { return null; }
}

/** Short plain-text brief for the assistants (persona and analyst). */
export function styleBrief(p: StyleProfile | null): string {
  if (!p) return "";
  const d = DISC_INFO[p.disc.primary];
  return [
    `Communication style estimate (${p.confidence} confidence, from ${p.words} words of their own public writing; not a personality assessment):`,
    `DISC ${d.name} (${d.color})${p.disc.secondary ? " with " + DISC_INFO[p.disc.secondary].name + " (" + DISC_INFO[p.disc.secondary].color + ")" : ""}: ${d.short}.`,
    `Preference leanings: ${p.leans.EI.label}, ${p.leans.SN.label}, ${p.leans.TF.label}, ${p.leans.JP.label} (type leaning ${p.type}).`,
    `How to talk to them: ${p.howToTalk.join(" ")}`,
    `Avoid: ${p.avoid.join(" ")}`,
  ].join("\n");
}
