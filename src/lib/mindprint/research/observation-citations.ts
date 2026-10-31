import type { EvidenceRecord, Mindprint } from "../types";
import { NOTEBOOK_RESEARCH_SOURCES } from "./work-life-sources";

export interface ObservationCitation {
  sourceId: string;
  sourceName: string;
  sourceUrl?: string;
  excerpt: string;
  observationType: EvidenceRecord["observationType"];
  sourceDate: string;
}
export interface CitedObservation {
  observationId: string;
  statement: string;
  citations: ObservationCitation[];
  status: "source-backed" | "needs-source";
  researchContext: { id: string; title: string; url: string }[];
  limitation: string;
}

/** Evidence citations are distinct from general research about a construct. */
export function citeObservation(record: EvidenceRecord, mindprint: Mindprint, researchIds: string[] = []): CitedObservation {
  const source = mindprint.sources.find(s => s.id === record.sourceId);
  const excerpt = record.rawExcerpt?.trim() ?? "";
  const matchesSource = !!source && !!excerpt && !!source.text && source.text.toLocaleLowerCase().includes(excerpt.toLocaleLowerCase());
  const citations: ObservationCitation[] = matchesSource ? [{
    sourceId: source.id,
    sourceName: source.name,
    sourceUrl: source.url,
    excerpt,
    observationType: record.observationType,
    sourceDate: source.date,
  }] : [];
  const researchContext = researchIds.flatMap(id => {
    const entry = NOTEBOOK_RESEARCH_SOURCES.find(s => s.id === id);
    return entry?.reviewStatus === "source-verified" && entry.url ? [{ id: entry.id, title: entry.title, url: entry.url }] : [];
  });
  return {
    observationId: record.id,
    statement: record.normalizedSignal,
    citations,
    status: citations.length ? "source-backed" : "needs-source",
    researchContext,
    limitation: "Source-backed observations describe recorded communications, not private circumstances, clinical conditions, or validated personality predictions.",
  };
}
export function citeMindprint(mindprint: Mindprint) {
  return mindprint.evidence.map(e => citeObservation(e, mindprint));
}
