/**
 * Deterministic inference layer for One View and the Information layers panel.
 *
 * When a screen has no confirmed evidence for a value, this module derives a
 * high-probability estimate from what the profile already holds: saved records,
 * verbatim quotes and their sources. Rules are keyword / phrasing patterns only:
 * no model call, no paid API, same input → same output.
 *
 * Rules every caller must keep:
 * - An inferred value is NEVER written back as a confirmed record, hypothesis,
 *   date or relationship. It lives only in the `Inferred` objects returned here.
 * - Every inferred value carries the verbatim text it came from (`cites`) and
 *   the rule that produced it (`basis`). Nothing is shown without a citation.
 * - Values under INFER_MIN are dropped instead of shown.
 */
import type { BankQuote } from "./omni-coverage";

/** Minimum probability (0-100) an inferred value needs to be shown. */
export const INFER_MIN = 60;

export type InferCite = { text: string; host: string; url?: string; name: string };
export type Inferred<T> = { inferred: true; value: T; p: number; basis: string; cites: InferCite[] };
/** One unit of saved text the rules read: a verbatim quote or a saved record, with its source. */
export type InferUnit = { id: string; text: string; host: string; url?: string; name: string; year?: number; voice?: boolean };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const cite = (u: InferUnit): InferCite => ({ text: u.text, host: u.host, url: u.url, name: u.name });
const inferred = <T>(value: T, p: number, basis: string, units: InferUnit[]): Inferred<T> | null =>
  p >= INFER_MIN && units.length ? { inferred: true, value, p: Math.round(p), basis, cites: units.slice(0, 3).map(cite) } : null;

export const unitFromBank = (q: BankQuote): InferUnit => ({ id: q.id, text: q.text, host: q.host, url: q.url, name: q.name, year: q.year, voice: q.voice });

// ---------- Information layers: every record into every layer it plausibly belongs to ----------
export type InferLayer = "history" | "communication" | "decisions" | "work" | "affiliations" | "business";
const LAYER_RULES: Record<InferLayer, { re: RegExp; why: string }[]> = {
  history: [
    { re: /\b(?:ceo|cto|cfo|coo|cmo|founder|co-?founder|owner|director|manager|head of|vp|vice president|president|engineer|architect|consultant|analyst|officer|principal)\b/i, why: "role title" },
    { re: /\b(?:graduat\w*|degree|universit\w*|college|school|mba|m\.?s\.?c?|b\.?a\.?|ph\.?d|certified|certification|diploma)\b/i, why: "education or certification" },
    { re: /\b(?:joined|previously|formerly|worked (?:at|for|as)|career|years? (?:of|in) )/i, why: "career history phrasing" },
  ],
  communication: [
    { re: /\b(?:speak\w*|spoke|talk\w*|podcast|interview\w*|keynote|webinar|panel|present\w*)\b/i, why: "speaking or appearance" },
    { re: /\b(?:wrote|writ\w*|post\w*|newsletter|article|blog|share\w*|publish\w*|comment\w*)\b/i, why: "writing or publishing" },
    { re: /\b(?:message|email|reach out|connect\w*|conversation|feedback|ask(?:ed)? me)\b/i, why: "how they contact people" },
  ],
  decisions: [
    { re: /\b(?:decid\w*|decision|chose|choose|choosing|opted|committed)\b/i, why: "decision wording" },
    { re: /\b(?:because|so that|in order to|the reason|that's why|which is why)\b/i, why: "a stated reason" },
    { re: /\b(?:priorit\w*|strategy|strategic|focus(?:ed)? on|instead of|rather than|bet on|pivot\w*|before (?:i|we) )/i, why: "a priority or trade-off" },
  ],
  work: [
    { re: /\b(?:built|build\w*|launch\w*|deliver\w*|ship\w*|implement\w*|develop\w*|design\w*|creat\w*)\b/i, why: "work they did" },
    { re: /\b(?:project|program|product|platform|solution|system|service|campaign)s?\b/i, why: "a project or product" },
    { re: /\b(?:led|lead(?:ing)?|manag\w*|run(?:ning)?|oversee\w*|responsible for)\b/i, why: "responsibility" },
  ],
  affiliations: [
    { re: /\b(?:member of|board (?:of|member)|advis[eo]r (?:to|for|at)|fellow|ambassador|alumn\w*|chapter|association|council|society)\b/i, why: "membership or board role" },
    { re: /\b(?:partner(?:ed|ship|s)? with|in partnership|affiliated|accredited|certified by|backed by)\b/i, why: "partnership or accreditation" },
  ],
  business: [
    { re: /\b(?:compan(?:y|ies)|startups?|business(?:es)?|smbs?|enterprises?|agenc(?:y|ies)|firms?|industry|market)\b/i, why: "company or market" },
    { re: /\b(?:clients?|customers?|revenue|sales|pricing|growth|brand\w*|b2b|saas|roi)\b/i, why: "clients, revenue or brand" },
    { re: /\$\s?\d|\b\d+(?:\.\d+)?\s?(?:%|percent|million|billion|[km]\b)/i, why: "a business figure" },
  ],
};
export const INFER_LAYERS = Object.keys(LAYER_RULES) as InferLayer[];
/** Every layer a text plausibly belongs to, strongest first. */
export function layersOf(text: string): InferLayer[] {
  return INFER_LAYERS.map(l => [l, LAYER_RULES[l].filter(r => r.re.test(text)).length] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([l]) => l);
}
/** Per-unit probability from the number of distinct rules a text hits: 1 → 62, 2 → 74, 3 → 86. */
const layerP = (hits: number) => (hits ? Math.min(90, 50 + 12 * hits) : 0);

export type LayerInference = Inferred<number> & { ids: string[] };
/**
 * Classify every unit into all layers it plausibly belongs to. `exclude(unit, layer)` returns true
 * when the unit is already a confirmed record of that layer, so it is not counted twice.
 */
export function inferLayers(units: InferUnit[], exclude: (u: InferUnit, layer: InferLayer) => boolean = () => false): Partial<Record<InferLayer, LayerInference>> {
  const out: Partial<Record<InferLayer, LayerInference>> = {};
  for (const layer of INFER_LAYERS) {
    const scored = units.filter(u => !exclude(u, layer)).map(u => {
      const why = LAYER_RULES[layer].filter(r => r.re.test(u.text)).map(r => r.why);
      return { u, p: layerP(why.length), why };
    }).filter(x => x.p >= INFER_MIN).sort((a, b) => b.p - a.p);
    if (!scored.length) continue;
    const p = scored.reduce((n, x) => n + x.p, 0) / scored.length;
    const whys = [...new Set(scored.flatMap(x => x.why))].slice(0, 3).join(", ");
    const r = inferred(scored.length, p, "Wording in " + scored.length + " saved record" + (scored.length === 1 ? "" : "s") + " matches this layer (" + whys + ")", scored.map(x => x.u));
    if (r) out[layer] = { ...r, ids: scored.map(x => x.u.id) };
  }
  return out;
}

// ---------- Hypotheses drafted from saved quotes (LAB, REHEARSE) ----------
export type InferHypothesis = Inferred<string> & { code: string; key: string; short: string; use: string; step: string };
const HYP_RULES: { key: string; re: RegExp; claim: string; short: string; use: string; step: string }[] = [
  { key: "numbers", re: /\$\s?\d|\b\d+(?:\.\d+)?\s?(?:%|percent|x\b|million|billion|[km]\b)/i, claim: "Frames value in measurable results", short: "Leads with numbers", use: "Open with one figure they can check.", step: "PROOF" },
  { key: "clients", re: /\b(?:clients?|customers?|users?|founders?|businesses|smbs?|members)\b/i, claim: "Measures success by outcomes for the people they serve", short: "Client outcomes first", use: "Tie your ask to a result for their clients.", step: "PROBLEM" },
  { key: "growth", re: /\b(?:grow\w*|scal(?:e|ing|ed)|expand\w*|visib\w*|reach|momentum)\b/i, claim: "Motivated by growth and visibility", short: "Wants growth and reach", use: "Show where your idea grows their reach.", step: "OFFER" },
  { key: "systems", re: /\b(?:ai|automat\w*|data|technolog\w*|software|platform|tools?|systems?|workflows?)\b/i, claim: "Thinks in tools, systems and workflows", short: "Thinks in systems", use: "Name the tool or system and where it fits theirs.", step: "OFFER" },
  { key: "diligence", re: /\b(?:stud(?:y|ied|ies)|research\w*|careful\w*|verif\w*|vet\w*|risk\w*|trust\w*|proof|evidence|before (?:i|we))\b/i, claim: "Checks carefully before committing", short: "Checks before committing", use: "Bring proof and a low-risk first step.", step: "RISK" },
  { key: "team", re: /\b(?:we|our team|our people|together|collaborat\w*|partner\w*)\b/i, claim: "Credits the team and speaks in 'we'", short: "Credits the team", use: "Write the result as their team's win.", step: "OPEN" },
  { key: "helper", re: /\b(?:help\w*|support\w*|serv(?:e|ing|ice)|empower\w*|enabl\w*|mentor\w*)\b/i, claim: "Sees their role as helping others succeed", short: "Positions as a helper", use: "Ask how you can make their help go further.", step: "OPEN" },
  { key: "expertise", re: /\b(?:expert\w*|experience\w*|specialis\w*|specializ\w*|certified|years of)\b/i, claim: "Leads with expertise and credentials", short: "Leads with expertise", use: "Acknowledge their expertise before you advise.", step: "OPEN" },
  { key: "action", re: /\b(?:fast|quick\w*|today|immediately|ship\w*|launch\w*|execut\w*|get (?:it )?done|results?)\b/i, claim: "Biased toward action and fast results", short: "Biased to action", use: "End with one clear ask and a start date.", step: "ASK" },
];
/** Hypotheses with p ≥ INFER_MIN: a rule needs at least two distinct quotes. 2 → 68, 3 → 76, own voice +4. */
export function inferHypotheses(units: InferUnit[], max = 6): InferHypothesis[] {
  const out: InferHypothesis[] = [];
  for (const r of HYP_RULES) {
    const hit = units.filter(u => r.re.test(u.text));
    if (hit.length < 2) continue;
    const own = hit.filter(u => u.voice).length;
    const p = Math.min(88, 52 + 8 * hit.length + (own >= 2 ? 4 : 0));
    const sorted = [...hit].sort((a, b) => Number(!!b.voice) - Number(!!a.voice));
    const base = inferred(r.claim, p, hit.length + " saved quote" + (hit.length === 1 ? "" : "s") + (own ? " (" + own + " in their own words)" : "") + " use this pattern", sorted);
    if (base) out.push({ ...base, code: "", key: "inf:" + r.key, short: r.short, use: r.use, step: r.step });
  }
  return out.sort((a, b) => b.p - a.p).slice(0, max).map((h, i) => ({ ...h, code: "IH" + (i + 1) }));
}

// ---------- Dates and eras (ARC, TIDE) ----------
export type InferDate = Inferred<number> & { unit: InferUnit; kind: "stated" | "year" | "tenure" | "published" };
const STATED = /\b(since|founded(?: in)?|established(?: in)?|started(?: in)?|joined(?: in)?|launched(?: in)?|began(?: in)?|graduated(?: in)?|from|in)\s+((?:19|20)\d{2})\b/i;
const BARE = /\b(19[5-9]\d|20[0-4]\d)\b/;
const TENURE = /\b(\d{1,2})\+?\s+years?\b/i;
/** Best date for each unit: stated phrase (since/founded/joined …), a year in the text, tenure from the publication year, or the publication year. */
export function inferDates(units: InferUnit[], now = new Date()): InferDate[] {
  const max = now.getUTCFullYear(), out: InferDate[] = [];
  const ok = (y: number) => y >= 1950 && y <= max;
  for (const u of units) {
    const s = STATED.exec(u.text), b = BARE.exec(u.text), t = TENURE.exec(u.text);
    let r: InferDate | null = null;
    const make = (y: number, p: number, basis: string, kind: InferDate["kind"]) => { const x = inferred(y, p, basis, [u]); return x ? { ...x, unit: u, kind } : null; };
    if (s && ok(Number(s[2]))) r = make(Number(s[2]), /^(?:in|from)$/i.test(s[1]) ? 68 : 80, "The quote states “" + s[0] + "”", "stated");
    else if (b && ok(Number(b[1]))) r = make(Number(b[1]), 62, "The quote names the year " + b[1], "year");
    else if (t && u.year && ok(u.year - Number(t[1])) && Number(t[1]) <= 50) r = make(u.year - Number(t[1]), 62, "“" + t[0] + "” counted back from the source's " + u.year + " publication year", "tenure");
    else if (u.year && ok(u.year)) r = make(u.year, 70, "Source publication year " + u.year, "published");
    if (r) out.push(r);
  }
  return out.sort((a, b) => a.value - b.value);
}
/** The span of inferred years with its own probability (the weakest date it rests on). */
export function inferSpan(dates: InferDate[]): Inferred<[number, number]> | null {
  if (dates.length < 2) return null;
  const y0 = dates[0].value, y1 = dates[dates.length - 1].value;
  return inferred([y0, y1] as [number, number], Math.min(dates[0].p, dates[dates.length - 1].p), "Earliest and latest inferred dates", [dates[0].unit, dates[dates.length - 1].unit]);
}

// ---------- PRINT traits from quoted language ----------
export type TraitKey = "directness" | "length" | "register" | "mode" | "level" | "stance" | "voice";
export const TRAIT_ORDER: TraitKey[] = ["directness", "length", "register", "mode", "level", "stance", "voice"];
/** PRINT scale labels (left = 0, right = 100), in TRAIT_ORDER. */
export const TRAIT_LABELS: Record<TraitKey, [string, string]> = { directness: ["DIRECT", "DIPLOMATIC"], length: ["CONCISE", "DETAILED"], register: ["CHATTY", "FORMAL"], mode: ["STORY", "DATA"], level: ["ABSTRACT", "CONCRETE"], stance: ["EXPLORING", "DECISIVE"], voice: ["I", "WE"] };
/** Trait key for a PRINT row by its left label. */
export const traitKeyOf = (left: string) => TRAIT_ORDER.find(k => TRAIT_LABELS[k][0] === left);
/** Each trait: words pulling left (position 0) and right (100), matching the PRINT scale labels. */
const TRAIT_RULES: Record<Exclude<TraitKey, "length">, { left: RegExp; right: RegExp; l: string; r: string }> = {
  directness: { left: /\b(?:will|must|never|always|need to|have to|the point is|simply)\b/gi, right: /\b(?:maybe|perhaps|might|i think|i feel|i believe|hope|could|would love)\b/gi, l: "definite wording", r: "softening words" },
  register: { left: /!|\b(?:i'm|you're|we're|it's|don't|can't|gonna|awesome|super|love)\b/gi, right: /\b(?:therefore|furthermore|ensure|leverage|utili[sz]e|regarding|facilitate|comprehensive|organi[sz]ation)\b/gi, l: "casual wording", r: "formal wording" },
  mode: { left: /\b(?:i remember|story|once|when i was|years ago|journey|learned)\b/gi, right: /\$\s?\d|\b\d+(?:\.\d+)?\s?(?:%|percent|x\b|million|billion|[km]\b)|\b(?:data|metrics?|numbers?|roi)\b/gi, l: "story wording", r: "figures and data" },
  level: { left: /\b(?:vision|future|transform\w*|mission|innovat\w*|ideas?|purpose|believe)\b/gi, right: /\b(?:step|today|this week|install\w*|site|team|process|checklist|\d+)\b/gi, l: "big-idea wording", r: "specifics" },
  stance: { left: /\?|\b(?:wonder|explore|consider|options?|what if|curious)\b/gi, right: /\b(?:will|decided|must|now|commit\w*|done)\b/gi, l: "open questions", r: "decisive wording" },
  voice: { left: /\b(?:i|me|my|mine)\b/gi, right: /\b(?:we|us|our|ours|team)\b/gi, l: "“I” wording", r: "“we” wording" },
};
const count = (re: RegExp, s: string) => (s.match(re) ?? []).length;
/** Trait positions (0-100) for every trait with enough quoted language. Own-voice quotes are used when there are at least three. */
export function inferTraits(units: InferUnit[]): Partial<Record<TraitKey, Inferred<number>>> {
  const own = units.filter(u => u.voice), pool = own.length >= 3 ? own : units;
  const out: Partial<Record<TraitKey, Inferred<number>>> = {};
  if (pool.length >= 3) {
    const words = pool.map(u => {
      const s = u.text.split(/(?<=[.!?])\s+/).filter(x => x.trim().split(/\s+/).length >= 2);
      return s.length ? s.reduce((n, x) => n + x.split(/\s+/).length, 0) / s.length : u.text.split(/\s+/).length;
    });
    const avg = words.reduce((a, b) => a + b, 0) / words.length;
    const r = inferred(Math.round(clamp(((avg - 8) / 20) * 100, 4, 96)), Math.min(82, 50 + 5 * pool.length), "Average " + Math.round(avg) + " words per sentence across " + pool.length + " quotes", pool);
    if (r) out.length = r;
  }
  for (const key of Object.keys(TRAIT_RULES) as Exclude<TraitKey, "length">[]) {
    const rule = TRAIT_RULES[key];
    let L = 0, R = 0; const used: InferUnit[] = [];
    for (const u of pool) { const l = count(rule.left, u.text), rr = count(rule.right, u.text); if (l + rr) used.push(u); L += l; R += rr; }
    if (used.length < 2 || L + R < 2) continue;
    const v = Math.round(clamp(50 + 46 * ((R - L) / (L + R)), 4, 96));
    // Lopsided evidence is more reliable than a near tie.
    const p = Math.min(86, 48 + 5 * used.length + 10 * Math.abs(R - L) / (L + R));
    const r = inferred(v, p, R + " × " + rule.r + " vs " + L + " × " + rule.l + " in " + used.length + " quotes", used);
    if (r) out[key] = r;
  }
  return out;
}

// ---------- All of it, once per profile ----------
export type MindprintInference = {
  hypotheses: InferHypothesis[];
  dates: InferDate[];
  span: Inferred<[number, number]> | null;
  traits: Partial<Record<TraitKey, Inferred<number>>>;
};
export function inferMindprint(units: InferUnit[], now = new Date()): MindprintInference {
  const dates = inferDates(units, now);
  return { hypotheses: inferHypotheses(units), dates, span: inferSpan(dates), traits: inferTraits(units) };
}
/** Short label for an inferred value: "INFERRED · 72%". */
export const inferLabel = (p: number) => "INFERRED · " + Math.round(p) + "%";
