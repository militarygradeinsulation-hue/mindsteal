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
