// Shared (client-safe) types for the investigative dossier produced by Autofill.
export type Cited = { text: string; sourceUrl: string };
export type DossierTrait = { label: string; explanation: string; confidence: number; evidence: Cited[] };
export type MbtiLetter = { axis: "E/I" | "S/N" | "T/F" | "J/P"; letter: string; lean: number; confidence: number; explanation: string; evidence: Cited[] };

export type Inference = {
  category: string; claim: string; probability: number; reasoning: string;
  chain: string[]; supporting: Cited[]; contradicting: Cited[]; wouldChangeIf: string; basis: "direct" | "triangulated" | "extrapolated";
  /** Observable test: what you would see in a meeting, email or post if the claim is true. */
  prediction?: string;
  /** 0-100: specific to this person (high) vs. true of most people in the same role (low). */
  individuation?: number;
};
export const TONES = ["pride", "drive", "warmth", "caution", "frustration", "neutral"] as const;
export const TONE_TARGETS = ["event", "person", "thing", "self", "none"] as const;
export const TONE_STANCES = ["pleased", "displeased", "approve", "disapprove", "like", "dislike", "none"] as const;
/** Appraisal of one verbatim public quote: the tone it shows and what it reacts to.
 * The tone of public words, never a reading of private feelings. `words` is the exact
 * phrase inside `text` that carries the tone, so every label stays cited. */
export type ToneRead = {
  text: string; sourceUrl: string; tone: typeof TONES[number];
  /** -100 (negative) .. 100 (positive) */ valence: number;
  /** 0 (calm) .. 100 (charged) */ arousal: number;
  /** 0 (yielding) .. 100 (in control) */ dominance: number;
  target: typeof TONE_TARGETS[number]; stance: typeof TONE_STANCES[number]; words: string;
};
export type MindsetProfile = {
  coreBeliefs: string[]; mentalModels: string[]; valuesHierarchy: string[]; vocabulary: string[];
  communicationRules: string[]; decisionHeuristics: string[]; persuadedBy: string[]; turnedOffBy: string[];
};

export interface Dossier {
  /** Literal background recovery did not run a new interpretive analysis. */
  synthesisStatus?: "facts_only";
  inferences?: Inference[];
  mindset?: MindsetProfile;
  /** Cited tone appraisals of the subject's own public words (Rebuild analysis and scans). */
  tones?: ToneRead[];
  generatedAt: string;
  summary: string;
  location: string;
  education: { school: string; detail: string; years: string; sourceUrl: string }[];
  career: { organization: string; title: string; years: string; sourceUrl: string }[];
  businesses: { name: string; relationship: string; description: string; url: string; sourceUrl: string }[];
  links: { platform: string; url: string; note: string }[];
  topics: string[];
  psychology: {
    overview: string;
    motivators: DossierTrait[];
    workingStyle: DossierTrait[];
    decisionStyle: DossierTrait[];
    pressurePoints: DossierTrait[];
    howToEngage: string[];
  };
  mbti: { type: string; confidence: number; letters: MbtiLetter[]; caveat: string } | null;
  sources: { url: string; title: string; kind: string }[];
  searchedPages: number;
}


// This is a presentation and generation gate, not a statistical probability.
// Keep the legacy probability field for stored reports and outcome history.
const normalizedQuote = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const unsupported = /\b(?:no (?:verbatim |direct |supporting |attributable )?(?:evidence|facts|proof|quotes?)|(?:could not|couldn't|cannot|can't|unable to) (?:find|verify|establish|confirm)|(?:insufficient|not enough|lack of) (?:evidence|facts|information|proof|data)|not (?:found|supported|verified|established))\b/i;
function documentKey(value: string): string {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    url.searchParams.sort();
    return url.hostname.toLowerCase().replace(/^www\./, "") + url.pathname.replace(/\/+$/, "") + url.search;
  } catch { return ""; }
}
export function inferenceEvidence(f: Pick<Inference, "supporting" | "contradicting">) {
  const distinct = (rows: Cited[] = []) => {
    const seen = new Set<string>();
    return rows.filter(c => {
      if (!c || typeof c.text !== "string" || typeof c.sourceUrl !== "string") return false;
      const key = normalizedQuote(c.text);
      if (key.length < 30 || key.split(" ").length < 5 || !documentKey(c.sourceUrl) || seen.has(key)) return false;
      seen.add(key); return true;
    });
  };
  const supporting = distinct(f.supporting);
  const contradicting = distinct(f.contradicting);
  return { supporting, contradicting, passages: supporting.length, documents: new Set(supporting.map(c => documentKey(c.sourceUrl))).size };
}
export function supportedInference(f: Inference, verify: (c: Cited) => boolean = () => true): Inference | null {
  if (!f?.claim?.trim() || !f.category?.trim() || !["direct", "triangulated", "extrapolated"].includes(f.basis) ||
      unsupported.test([f.claim, f.reasoning, ...(f.chain ?? [])].join(" ")) ||
      (typeof f.individuation === "number" && f.individuation < 40)) return null;
  const evidence = inferenceEvidence({ supporting: (f.supporting ?? []).filter(verify), contradicting: (f.contradicting ?? []).filter(verify) });
  if (!evidence.passages || (f.basis !== "direct" && (evidence.passages < 2 || evidence.documents < 2))) return null;
  // A quote must have some specific vocabulary in common with the conclusion.
  // This conservative screen is not semantic proof; the original quote remains visible.
  const stop = new Set(["their", "there", "these", "those", "which", "would", "about", "based", "likely", "person", "appears", "suggests", "professional", "because", "people", "someone", "approach", "style", "tends", "using", "often", "across"]);
  const anchors = [...new Set(normalizedQuote(f.claim).split(" ").filter(w => w.length >= 5 && !stop.has(w)))];
  const cited = " " + normalizedQuote(evidence.supporting.map(c => c.text).join(" ")) + " ";
  if (anchors.length && !anchors.some(w => cited.includes(" " + w + " ") || (w.length >= 7 && cited.includes(" " + w.slice(0, -2))))) return null;
  return { ...f, supporting: evidence.supporting, contradicting: evidence.contradicting, chain: (f.chain ?? []).filter(x => typeof x === "string" && x.trim()) };
}
export function inferenceEvidenceLabel(f: Inference): string {
  const evidence = inferenceEvidence(f);
  if (evidence.contradicting.length) return "Mixed evidence";
  return evidence.documents >= 2 ? "Multiple cited documents" : "One cited document";
}
