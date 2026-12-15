import { isSubstantivePassage } from "./facts-only";
/** Additive ScrapeGraphAI-compatible evidence layer.
 *
 * This module does not crawl, call models, or replace existing research providers.
 * It turns pages already accepted by Mindprint's identity gates into
 * source-verifiable structured observations, and validates optional output
 * from the open-source Python ScrapeGraphAI worker.
 */
import { publicResearchUrl } from "./research-attribution";

export type GraphEvidenceKind =
  | "identity" | "role" | "organization" | "business" | "communication"
  | "priority" | "process" | "technology" | "market" | "other";

export type ResearchGraphDocument = {
  url: string;
  title: string;
  text: string;
  evidenceClass?: "page" | "search_excerpt";
};

export type ResearchGraphFact = {
  kind: GraphEvidenceKind;
  quote: string;
  sourceUrl: string;
  sourceTitle: string;
  /** A quoted observation, never a guess about someone's private motives. */
  basis: "source_quote";
};
export type ResearchGraphResult = {
  engine: "local" | "scrapegraphai";
  facts: ResearchGraphFact[];
  pages: number;
};

const KINDS: readonly GraphEvidenceKind[] = [
  "identity", "role", "organization", "business", "communication", "priority",
  "process", "technology", "market", "other",
] as const;
const KINDS_SET = new Set<string>(KINDS);
const normalize = (text: string): string => text.replace(/\s+/g, " ").trim();
const comparable = (text: string): string => normalize(text).toLowerCase();

function kindOf(text: string): GraphEvidenceKind {
  const t = text.toLowerCase();
  if (/\b(?:ceo|founder|director|manager|president|engineer|officer|leads?|appointed|served as)\b/.test(t)) return "role";
  if (/\b(?:headquarters|subsidiar|organization|company|employer|employed|joined|team)\b/.test(t)) return "organization";
  if (/\b(?:customer|clients?|sales|marketing|revenue|conversion|procurement|pricing)\b/.test(t)) return "business";
  if (/\b(?:decision|priority|goal|mission|focus|objective)\b/.test(t)) return "priority";
  if (/\b(?:workflow|process|implementation|handoff|operations|delivery)\b/.test(t)) return "process";
  if (/\b(?:technology|software|system|cloud|platform|api|data)\b/.test(t)) return "technology";
  if (/\b(?:industry|competit|market|demand|segment)\b/.test(t)) return "market";
  if (/\b(?:wrote|said|spoke|published|interview|presented|communicat)\b/.test(t)) return "communication";
  return "other";
}

/** Reject candidates that are response boilerplate, inaccessible pages or unsupported sources. */
function acceptedDocument(doc: ResearchGraphDocument): boolean {
  const safe = publicResearchUrl(doc.url);
  return Boolean(safe && new URL(safe).protocol === "https:" &&
    doc.evidenceClass !== "search_excerpt" &&
    normalize(doc.text).length >= 120 &&
    !/\b(?:access denied|captcha|enable javascript|sign in to view)\b/i.test(doc.text.slice(0, 300)));
}

function findDocument(docs: ResearchGraphDocument[], sourceUrl: string) {
  const target = publicResearchUrl(sourceUrl);
  return target && docs.find(doc => publicResearchUrl(doc.url) === target);
}

/** Validate exact words against the original retrieved page; reject invented citations and facts. */
export function verifiedGraphFacts(
  candidates: readonly { kind?: string; quote?: string; sourceUrl?: string }[],
  documents: readonly ResearchGraphDocument[],
  maxFacts = 12,
): ResearchGraphFact[] {
  const accepted = documents.filter(acceptedDocument).slice(0, 6);
  const seen = new Set<string>();
  const facts: ResearchGraphFact[] = [];
  for (const candidate of candidates.slice(0, 60)) {
    const quote = normalize(candidate.quote || "");
    const url = candidate.sourceUrl || "";
    const doc = findDocument(accepted, url);
    if (!doc || quote.length < 30 || quote.length > 600 || !isSubstantivePassage(quote)) continue;
    // Whitespace normalisation is allowed; paraphrases and unverifiable
    // AI claims are not. The browser content is the authority here.
    if (!comparable(doc.text).includes(comparable(quote))) continue;
    const signature = doc.url + "|" + comparable(quote);
    if (seen.has(signature)) continue;
    seen.add(signature);
    facts.push({
      kind: KINDS_SET.has(candidate.kind || "") ? candidate.kind as GraphEvidenceKind : kindOf(quote),
      quote, sourceUrl: doc.url, sourceTitle: doc.title.slice(0, 180), basis: "source_quote",
    });
    if (facts.length >= maxFacts) break;
  }
  return facts;
}

/** No-cost baseline: extract literal paragraphs from existing, identity-checked pages. */
export function localResearchGraph(documents: readonly ResearchGraphDocument[], maxFacts = 12): ResearchGraphResult {
  const docs = documents.filter(acceptedDocument).slice(0, 4);
  const candidates: { kind: string; quote: string; sourceUrl: string }[] = [];
  for (const doc of docs) {
    const paragraphs = doc.text.split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/)
      .map(normalize).filter(text => text.length >= 55 && text.length <= 600);
    const ranked = paragraphs.filter(isSubstantivePassage).map((quote, index) => ({
      quote, index, score: (
        /\b(?:ceo|president|founder|director|engineer|operations|customers?|sales|team|company)\b/i.test(quote) ? 3 : 0
      ) + (/\b(?:led|built|designed|launched|published|developed|implemented|managed|responsible)\b/i.test(quote) ? 2 : 0)
      + (index <= 6 ? 1 : 0),
    })).sort((a, b) => b.score - a.score || a.index - b.index);
    for (const { quote } of ranked.slice(0, 5)) {
      candidates.push({ kind: kindOf(quote), quote, sourceUrl: doc.url });
    }
  }
  return { engine: "local", facts: verifiedGraphFacts(candidates, docs, maxFacts), pages: docs.length };
}

/** Merge optional Python results without repeating facts or weakening source verification. */
export function mergeResearchGraph(
  local: ResearchGraphResult, fromWorker: readonly { kind?: string; quote?: string; sourceUrl?: string }[],
  documents: readonly ResearchGraphDocument[],
): ResearchGraphResult {
  const worker = verifiedGraphFacts(fromWorker, documents);
  if (!worker.length) return local;
  const merged = verifiedGraphFacts(
    [...worker, ...local.facts].map(f => ({ kind: f.kind, quote: f.quote, sourceUrl: f.sourceUrl })),
    documents, 16,
  );
  return { engine: "scrapegraphai", facts: merged, pages: local.pages };
}
