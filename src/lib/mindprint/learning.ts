import type { Inference } from "./dossier";
import type { Mindprint, PredictionOutcome } from "./types";

/**
 * The learning loop.
 *
 * Each hypothesis is a prediction. Owner-logged outcomes update it with a Beta-Bernoulli
 * posterior (one person, one hypothesis). Across every profile, outcomes also calibrate the
 * model itself: if hypotheses stated at 70% come true 50% of the time, new 70% hypotheses
 * are shown nearer 50%. Calibration is shrunk toward the stated value until enough outcomes exist.
 */

export type OutcomeResult = PredictionOutcome["result"];

/** Stable key for a hypothesis across rebuilds (same category + claim). */
export function hypothesisKey(f: Pick<Inference, "category" | "claim">): string {
  const s = `${f.category}|${f.claim}`.toLowerCase().replace(/[^a-z0-9|]+/g, " ").trim();
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return "h" + (h >>> 0).toString(36);
}

/** Prior strength: a stated 70% behaves like 2.8 hits out of 4 observations. */
const PRIOR_WEIGHT = 4;

export function posterior(statedPct: number, outcomes: PredictionOutcome[]): { pct: number; n: number } {
  const p = Math.min(0.95, Math.max(0.05, statedPct / 100));
  let a = p * PRIOR_WEIGHT, b = (1 - p) * PRIOR_WEIGHT, n = 0;
  for (const o of outcomes) {
    if (o.result === "confirmed") { a += 1; n++; }
    else if (o.result === "refuted") { b += 1; n++; }
  }
  return { pct: Math.round((a / (a + b)) * 100), n };
}

export type CalibrationBin = { lo: number; hi: number; n: number; stated: number; actual: number };
export type Calibration = { n: number; brier: number | null; bins: CalibrationBin[]; byCategory: { category: string; n: number; actual: number; stated: number }[] };

const BIN_EDGES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 101];

/** Calibration across every profile's decided outcomes (confirmed or refuted). */
export function calibration(mindprints: Pick<Mindprint, "predictionOutcomes">[]): Calibration {
  const decided = mindprints.flatMap(m => m.predictionOutcomes ?? []).filter(o => (o.result === "confirmed" || o.result === "refuted") && Number.isFinite(o.stated) && o.stated >= 0 && o.stated <= 100);
  const bins: CalibrationBin[] = BIN_EDGES.slice(0, -1).map((lo, i) => ({ lo, hi: BIN_EDGES[i + 1]!, n: 0, stated: 0, actual: 0 }));
  const cats = new Map<string, { n: number; hits: number; stated: number }>();
  let brier = 0;
  for (const o of decided) {
    const y = o.result === "confirmed" ? 1 : 0, p = o.stated / 100;
    brier += (p - y) ** 2;
    const bin = bins.find(b => o.stated >= b.lo && o.stated < b.hi) ?? bins[bins.length - 1]!;
    bin.n++; bin.stated += o.stated; bin.actual += y * 100;
    const c = cats.get(o.category) ?? { n: 0, hits: 0, stated: 0 };
    c.n++; c.hits += y; c.stated += o.stated; cats.set(o.category, c);
  }
  for (const b of bins) if (b.n) { b.stated = Math.round(b.stated / b.n); b.actual = Math.round(b.actual / b.n); }
  return {
    n: decided.length, brier: decided.length ? Math.round((brier / decided.length) * 1000) / 1000 : null, bins,
    byCategory: [...cats.entries()].map(([category, c]) => ({ category, n: c.n, actual: Math.round((c.hits / c.n) * 100), stated: Math.round(c.stated / c.n) })).sort((a, b) => b.n - a.n),
  };
}

/** Shrink stated probability toward what history says that confidence band (and category) actually delivers. */
export function calibrated(statedPct: number, category: string, cal: Calibration): number {
  let pct = statedPct;
  const bin = cal.bins.find(b => statedPct >= b.lo && statedPct < b.hi);
  if (bin?.n) { const w = bin.n / (bin.n + 10); pct = pct + w * (bin.actual - bin.stated); }
  const cat = cal.byCategory.find(c => c.category.toLowerCase() === category.toLowerCase());
  if (cat?.n) { const w = cat.n / (cat.n + 15); pct = pct + w * (cat.actual - cat.stated); }
  return Math.round(Math.min(95, Math.max(5, pct)));
}

/** Generation-time scoring shared by scan and rebuild: support, contradiction, stereotype check. */
export function scoreInference(f: Pick<Inference, "probability" | "basis" | "individuation">, supporting: number, contradicting: number): number {
  let p = Math.max(5, Math.min(95, f.probability));
  if (!supporting) p = Math.min(p, f.basis === "extrapolated" ? 45 : 55);
  if (f.basis === "extrapolated") p = Math.min(p, 70);
  // Would the model say this about anyone in the same role? Then it is a stereotype, not a read.
  if (typeof f.individuation === "number" && f.individuation < 40) p = Math.min(p, 55);
  if (contradicting) p = Math.round(p - (p - 50) * Math.min(0.6, contradicting * 0.25));
  return p;
}

/** Display view of one hypothesis after calibration and this person's logged outcomes. */
export function learnedView(f: Inference, mp: Pick<Mindprint, "predictionOutcomes">, cal: Calibration) {
  const key = hypothesisKey(f);
  const outcomes = (mp.predictionOutcomes ?? []).filter(o => o.key === key);
  const prior = calibrated(f.probability, f.category, cal);
  const post = posterior(prior, outcomes);
  return { key, outcomes, prior, pct: post.pct, decided: post.n };
}

export function withOutcome(mp: Mindprint, f: Inference, result: OutcomeResult, note = ""): Mindprint {
  const at = new Date().toISOString();
  const outcome: PredictionOutcome = { key: hypothesisKey(f), category: f.category, claim: f.claim.slice(0, 400), stated: Math.round(f.probability), result, at, ...(note.trim() ? { note: note.trim().slice(0, 500) } : {}) };
  return { ...mp, predictionOutcomes: [...(mp.predictionOutcomes ?? []), outcome].slice(-500), updatedAt: at };
}

export function withoutLastOutcome(mp: Mindprint, key: string): Mindprint {
  const list = [...(mp.predictionOutcomes ?? [])];
  for (let i = list.length - 1; i >= 0; i--) if (list[i]!.key === key) { list.splice(i, 1); break; }
  return { ...mp, predictionOutcomes: list, updatedAt: new Date().toISOString() };
}

export const OWNER_OBSERVATIONS_ID = "src_owner_observations";
export const OWNER_OBSERVATIONS_URL = "owner:observations";

/**
 * First-party observations become evidence: logged outcomes and the owner's own notes are
 * saved as one meeting-notes source so the next analysis cites and builds on them.
 */
export function ownerObservationsText(mp: Pick<Mindprint, "predictionOutcomes">, notes: { text: string; createdAt: string }[] = []): string {
  const lines: string[] = [];
  for (const o of mp.predictionOutcomes ?? []) {
    if (o.result === "unclear") continue;
    lines.push(`${o.at.slice(0, 10)}: Observed ${o.result === "confirmed" ? "as predicted" : "the opposite of the prediction"} for "${o.claim}".${o.note ? " " + o.note : ""}`);
  }
  for (const n of notes) if (n.text.trim()) lines.push(`${n.createdAt.slice(0, 10)}: ${n.text.trim().slice(0, 1500)}`);
  return lines.join("\n");
}

export function withOwnerObservations(mp: Mindprint, text: string): Mindprint {
  const others = (mp.sources ?? []).filter(s => s.id !== OWNER_OBSERVATIONS_ID);
  if (!text.trim()) return { ...mp, sources: others };
  return { ...mp, sources: [...others, {
    id: OWNER_OBSERVATIONS_ID, type: "meeting_notes", name: "Owner observations (logged outcomes and notes)",
    url: OWNER_OBSERVATIONS_URL, date: new Date().toISOString(), text, observationType: "user_provided", reliability: 0.9,
  }] };
}

// Lock the observable test before the outcome is known. Never backfill from historical feedback.
export function openTrial(mp:Mindprint,f:Inference,at=new Date().toISOString()):Mindprint{
 const key=hypothesisKey(f), trials=mp.forecastTrials??[]
 if(!f.prediction?.trim()||!f.supporting?.length||!Number.isFinite(f.probability)||f.probability<0||f.probability>100||trials.some(t=>t.key===key&&!t.closed))return mp
 return {...mp,updatedAt:at,forecastTrials:[...trials,{key,test:f.prediction.trim().slice(0,600),stated:Math.round(f.probability),opened:at}]}
}
export function closeTrial(mp:Mindprint,key:string,opened:string,result:OutcomeResult,at=new Date().toISOString()):Mindprint{
 return {...mp,updatedAt:at,forecastTrials:(mp.forecastTrials??[]).map(t=>t.key===key&&t.opened===opened&&!t.closed&&at>opened?{...t,result,closed:at}:t)}
}
export function trialScore(people:Mindprint[]){
 const trials=people.flatMap(p=>p.forecastTrials??[])
 const evaluated=trials.filter(t=>t.closed&&t.closed>t.opened&&(t.result==="confirmed"||t.result==="refuted")&&Number.isFinite(t.stated)&&t.stated>=0&&t.stated<=100)
 return {n:evaluated.length,unclear:trials.filter(t=>t.result==="unclear").length,brier:evaluated.length?evaluated.reduce((sum,t)=>sum+(t.stated/100-Number(t.result==="confirmed"))**2,0)/evaluated.length:null}
}
