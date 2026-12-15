import type { Mindprint, SourceDocument } from "./types";
import { isResearchSearchPreview } from "./research-source-provenance";

/**
 * Source-quality preflight used before Full/Intel report creation and inside
 * every rendered report. Describes *available evidence*, never a measurement
 * of personality accuracy or proof that every webpage is independent.
 */
export type ReportReadinessGrade = "ready" | "developing" | "limited";
export type ReportReadiness = {
  grade: ReportReadinessGrade;
  label: string;
  totalSources: number;
  searchPreviews: number;
  substantiveSources: number;
  shortSources: number;
  sourceDomains: number;
  independentlyRetrievedSources: number;
  independentDomains: number;
  traceableEvidence: number;
  untraceableEvidence: number;
  categories: number;
  duplicateDocuments: number;
  careerEntries: number;
  educationEntries: number;
  issues: string[];
  nextSteps: string[];
};

const tidy = (text: string) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();
const parsed = (value?: string): URL | null => {
  if (!value) return null;
  try {
    const uri = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
    return ["https:", "http:"].includes(uri.protocol) ? uri : null;
  } catch { return null; }
};
const sourceHost = (source: SourceDocument): string => parsed(source.url)?.hostname.toLowerCase().replace(/^www\./, "") || "";
const sourceKey = (source: SourceDocument) => {
  const url = parsed(source.url);
  if (url) return "url:" + url.hostname.replace(/^www\./, "").toLowerCase() +
    url.pathname.toLowerCase().replace(/\/+$/, "") + url.search;
  return "body:" + tidy(source.text).slice(0, 1200);
};

export function reportResearchReadiness(mp: Mindprint): ReportReadiness {
  const searchPreviews = mp.sources.filter(isResearchSearchPreview).length;
  const sources = mp.sources.filter(s => s.observationType !== "inferred" &&
    !isResearchSearchPreview(s) && typeof s.text === "string" && !!s.text.trim());
  const unique = new Map<string, SourceDocument>();
  let duplicateDocuments = 0;
  for (const source of sources) {
    const key = sourceKey(source);
    const previous = unique.get(key);
    // Manually supplied text and an independently retrieved document can
    // share a URL but MUST remain separate provenance records.
    const provenanceKey = source.observationType + ":" + key;
    const saved = unique.get(provenanceKey);
    if (saved) duplicateDocuments++;
    else unique.set(provenanceKey, source);
    if (!previous) unique.set(key, source);
  }
  const documents = [...unique.entries()].filter(([key]) => !key.startsWith("url:") && !key.startsWith("body:")).map(([, source]) => source);
  const substantive = documents.filter(s => s.text.trim().length >= 170);
  const observed = substantive.filter(s => s.observationType === "observed");
  const domains = new Set(substantive.map(sourceHost).filter(Boolean));
  const independent = new Set(observed.map(sourceHost).filter(Boolean));
  const originals = new Map(mp.sources.map(s => [s.id, s]));
  const dedupEvidence = new Map<string, { category: string; traceable: boolean }>();
  for (const evidence of mp.evidence) {
    const excerpt = (evidence.rawExcerpt || "").trim();
    const source = originals.get(evidence.sourceId);
    const key = evidence.sourceId + ":" + tidy(excerpt);
    if (dedupEvidence.has(key)) continue;
    // An extracted citation must actually be found in its recorded source.
    const traceable = !!source && excerpt.length >= 12 &&
      source.observationType !== "inferred" && !isResearchSearchPreview(source) &&
      tidy(source.text).includes(tidy(excerpt));
    dedupEvidence.set(key, { category: evidence.category, traceable });
  }
  const evidence = [...dedupEvidence.values()];
  const traceableEvidence = evidence.filter(e => e.traceable);
  const untraceableEvidence = evidence.length - traceableEvidence.length;
  const categories = new Set(traceableEvidence.map(e => e.category)).size;
  const careerEntries = Array.isArray(mp.dossier?.career) ? mp.dossier.career.length : 0;
  const educationEntries = Array.isArray(mp.dossier?.education) ? mp.dossier.education.length : 0;
  const issues: string[] = [];
  const nextSteps: string[] = [];
  if (searchPreviews) {
    issues.push(searchPreviews + " saved search preview(s) have no retrieved full-page text.");
    nextSteps.push("Retry these exact source URLs; retain identity clues until the publisher page is readable.");
  }
  if (substantive.length < 5) {
    issues.push("Only " + substantive.length + " substantive distinct sources (target: 5+).");
    nextSteps.push("Run web-wide research for interviews, company biographies, authored work and public talks.");
  }
  if (domains.size < 3) {
    issues.push("Only " + domains.size + " publisher domains represented (target: 3+).");
    nextSteps.push("Find separately published sources rather than more copies from one site.");
  }
  if (independent.size < 2) {
    issues.push("Only " + independent.size + " domains have independently retrieved substantive text (target: 2+).");
    nextSteps.push("Retrieve readable primary text and corroborate the professional identity from additional public sites.");
  }
  if (traceableEvidence.length < 10 || categories < 4) {
    issues.push(traceableEvidence.length + " source-traceable evidence items across " + categories + " categories (targets: 10+, 4+).");
    nextSteps.push("Add longer first-person passages and documented career/decision examples.");
  }
  if (untraceableEvidence) {
    issues.push(untraceableEvidence + " saved evidence item(s) could not be traced to exact captured source text.");
    nextSteps.push("Review missing or altered source excerpts before trusting those citations.");
  }
  if (!careerEntries || !educationEntries) {
    const missing = [!careerEntries ? "career" : "", !educationEntries ? "education" : ""].filter(Boolean).join(" and ");
    issues.push("Structured " + missing + " is not documented in this dossier.");
    nextSteps.push("Search for explicit identity-linked " + missing + " facts; leave unavailable fields unknown.");
  }
  if (duplicateDocuments) {
    issues.push(duplicateDocuments + " duplicate document(s) were counted in saved source records.");
    nextSteps.push("Consolidate duplicate captured pages without removing original user-provided material.");
  }
  const ready = substantive.length >= 5 && domains.size >= 3 && independent.size >= 2 &&
    traceableEvidence.length >= 10 && categories >= 4 && untraceableEvidence === 0;
  const developing = substantive.length >= 2 && traceableEvidence.length >= 5;
  return {
    grade: ready ? "ready" : developing ? "developing" : "limited",
    label: ready ? "Research-ready" : developing ? "Evidence developing" : "Limited source coverage",
    totalSources: mp.sources.length,
    searchPreviews,
    substantiveSources: substantive.length,
    shortSources: documents.length - substantive.length,
    sourceDomains: domains.size,
    independentlyRetrievedSources: observed.length,
    independentDomains: independent.size,
    traceableEvidence: traceableEvidence.length,
    untraceableEvidence,
    categories,
    duplicateDocuments,
    careerEntries,
    educationEntries,
    issues,
    nextSteps: [...new Set(nextSteps)],
  };
}

/** Require deliberate acknowledgement for evidence-limited Full/Intel reports. */
export function reportReadinessWarning(mp: Mindprint, format: "quick" | "full" | "intel"): string | null {
  if (format === "quick") return null;
  const result = reportResearchReadiness(mp);
  if (result.grade === "ready") return null;
  return [
    mp.subject.name + " has " + result.label.toLowerCase() + ".",
    result.substantiveSources + " substantial sources; " + result.independentDomains +
      " independently retrieved publisher domains; " + result.traceableEvidence + " source-traceable evidence signals.",
    "Gaps: " + result.issues.slice(0, 4).join(" "),
    "This report will clearly disclose its coverage limits. Run Auto Research or add verified sources to strengthen it.",
    "Create the Full/Intel report with these limitations anyway?",
  ].join("\n\n");
}
