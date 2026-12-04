// Shared (client-safe) types for the investigative dossier produced by Autofill.
export type Cited = { text: string; sourceUrl: string };
export type DossierTrait = { label: string; explanation: string; confidence: number; evidence: Cited[] };
export type MbtiLetter = { axis: "E/I" | "S/N" | "T/F" | "J/P"; letter: string; lean: number; confidence: number; explanation: string; evidence: Cited[] };

export type Inference = {
  category: string; claim: string; probability: number; reasoning: string;
  chain: string[]; supporting: Cited[]; contradicting: Cited[]; wouldChangeIf: string; basis: "direct" | "triangulated" | "extrapolated";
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


/** Display-only evidence gate. Never changes the persisted dossier. */
export function evidenceOnlyDossier(d: Dossier, sources: readonly import("./types").SourceDocument[]): Dossier {
  const clean = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  const key = (s: string) => { try { const u = new URL(s); u.hash = ""; return u.href.replace(/\/$/, ""); } catch { return ""; } };
  const corpus = sources.filter(s => s.observationType !== "inferred" && !/^Search result corroboration:/i.test(s.name.trim()) && !!s.text?.trim());
  const verified = (c: Cited) => !!c?.sourceUrl && !!key(c.sourceUrl) && typeof c.text === "string" && clean(c.text).length > 12 &&
    corpus.some(s => !!s.url && key(s.url) === key(c.sourceUrl) && clean(s.text).includes(clean(c.text)));
  const distinct = (items: Cited[]) => [...new Map(items.filter(verified).map(c => [key(c.sourceUrl) + "|" + clean(c.text), c])).values()];
  const traits = (items: DossierTrait[] = []) => items.map(t => ({ ...t, evidence: distinct(t.evidence ?? []) })).filter(t => t.evidence.length);
  const present = (s: string) => typeof s === "string" && !!s.trim() && !/^(?:unknown|not (?:found|provided|available|observed|established|verified)|insufficient evidence|n\/a|none|undetermined)(?:[.!]?$| in | from | yet$)/i.test(s.trim());
  const inferences = (d.inferences ?? []).map(f => ({ ...f, supporting: distinct(f.supporting ?? []), contradicting: distinct(f.contradicting ?? []) }))
    .filter(f => present(f.claim) && f.supporting.length && (f.basis === "direct" || (new Set(f.supporting.map(c => key(c.sourceUrl))).size >= 2 && new Set(f.supporting.map(c => clean(c.text))).size >= 2)));
  const psychology = { ...d.psychology, motivators: traits(d.psychology.motivators), workingStyle: traits(d.psychology.workingStyle), decisionStyle: traits(d.psychology.decisionStyle), pressurePoints: traits(d.psychology.pressurePoints) };
  const hasBehavior = !!(inferences.length || psychology.motivators.length || psychology.workingStyle.length || psychology.decisionStyle.length || psychology.pressurePoints.length);
  const supportedText = [...inferences.map(f => f.claim), ...[...psychology.motivators, ...psychology.workingStyle, ...psychology.decisionStyle, ...psychology.pressurePoints].flatMap(t => [t.label, t.explanation])].map(clean);
  const grounded = (s: string) => present(s) && (supportedText.some(t => t === clean(s) || (clean(s).length > 18 && t.includes(clean(s)))) || (clean(s).length > 3 && corpus.some(doc => clean(doc.text).includes(clean(s)))));
  const mindset = d.mindset ? Object.fromEntries(Object.entries(d.mindset).map(([k, v]) => [k, (v as string[]).filter(grounded)])) as MindsetProfile : undefined;
  const letters = d.mbti?.letters.map(l => ({ ...l, evidence: distinct(l.evidence ?? []) })).filter(l => l.evidence.length) ?? [];
  return { ...d, summary: present(d.summary) ? d.summary : "", location: present(d.location) ? d.location : "",
    inferences, mindset: mindset && Object.values(mindset).some(v => v.length) ? mindset : undefined,
    psychology: { ...psychology, overview: hasBehavior && present(psychology.overview) ? psychology.overview : "", howToEngage: hasBehavior ? psychology.howToEngage.filter(present) : [] },
    mbti: d.mbti && letters.length === 4 ? { ...d.mbti, letters } : null };
}
