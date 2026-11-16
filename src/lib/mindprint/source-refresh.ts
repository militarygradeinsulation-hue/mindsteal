import { extractEvidence } from "./extract";
import { isResearchSearchPreview } from "./research-source-provenance";
import { linkedInProfileSlug } from "./public-source-discovery";
import { samePublicUrl } from "./source-candidate-review";
import type { EvidenceRecord, SourceDocument, SourceType } from "./types";

const comparableText = (text: string) => text.replace(/\s+/g, " ").trim();

/** Keep captured text when a provider returns a shorter or incomplete refresh. */
export function mergeCapturedText(saved: string, incoming: string): string {
  const previous = comparableText(saved);
  const next = comparableText(incoming);
  if (!next || previous.includes(next)) return saved;
  if (!previous) return incoming.trim();
  if (next.includes(previous)) return incoming.trim();
  // Complementary excerpts are useful too. Retain the old text and append only
  // new paragraphs, rather than replacing one partial capture with another.
  let merged = saved;
  for (const paragraph of incoming.trim().split(/\n\s*\n/)) {
    if (!comparableText(merged).includes(comparableText(paragraph))) {
      merged += "\n\n" + paragraph;
    }
  }
  return merged;
}

function sameSource(saved: SourceDocument, incoming: SourceDocument): boolean {
  // A pasted/manual document must not become observed research on a refresh.
  // Keep separate provenance when a URL has both manual and automatic text.
  if (saved.observationType !== incoming.observationType) return false;
  // Structured provider facts are not the same document as a separately
  // retrieved LinkedIn page, even when both cite the canonical profile URL.
  if (saved.type === "linkedin_connector" || incoming.type === "linkedin_connector")
    if (saved.type !== incoming.type) return false;
  if (saved.url && incoming.url) {
    const normalize = (url: string) => url.trim().toLowerCase().replace(/\/+$/, "");
    return normalize(saved.url) === normalize(incoming.url) || samePublicUrl(saved.url, incoming.url);
  }
  return !saved.url && !incoming.url && saved.type === incoming.type &&
    comparableText(saved.text) === comparableText(incoming.text);
}

/** Merge a successful research result into the latest saved state. */
export function mergeResearchSources(
  existingSources: readonly SourceDocument[],
  existingEvidence: readonly EvidenceRecord[],
  incomingSources: readonly SourceDocument[],
): { sources: SourceDocument[]; evidence: EvidenceRecord[]; added: number; refreshed: number } {
  const sources = [...existingSources];
  const changed = new Set<number>();
  for (const incoming of incomingSources) {
    if (!incoming.text.trim()) continue;
    const index = sources.findIndex(saved => sameSource(saved, incoming));
    if (index < 0) {
      changed.add(sources.length);
      sources.push({ ...incoming });
      continue;
    }
    const saved = sources[index];
    const wasPreview = isResearchSearchPreview(saved);
    const isPreview = isResearchSearchPreview(incoming);
    // A search preview is an identity clue, not source-page evidence. Never
    // replace or append it to an already retrieved full page.
    if (!wasPreview && isPreview) continue;
    if (wasPreview && !isPreview) {
      // Promote the same URL and stable ID when a full page is finally read.
      // The old preview may be unrelated page metadata: do not merge it into
      // the verified body or retain its "Search result" extraction block.
      sources[index] = { ...saved, type: incoming.type, name: incoming.name,
        text: incoming.text.trim(), reliability: incoming.reliability, date: incoming.date };
      changed.add(index);
      continue;
    }
    const text = mergeCapturedText(saved.text, incoming.text);
    if (text === saved.text) continue;
    // Preserve IDs and citation metadata, including the user's source name.
    sources[index] = { ...saved, text };
    changed.add(index);
  }

  const records = new Map<string, EvidenceRecord>();
  const promotedIds = new Set([...changed]
    .filter(index => index < existingSources.length &&
      isResearchSearchPreview(existingSources[index]) && !isResearchSearchPreview(sources[index]))
    .map(index => sources[index].id));
  for (const record of [...existingEvidence.filter(record => {
    if (!promotedIds.has(record.sourceId)) return true;
    const source = sources.find(source => source.id === record.sourceId);
    const clean = (value: string) => value.replace(/\\s+/g, " ").toLowerCase().trim();
    return !!source && clean(source.text).includes(clean(record.rawExcerpt));
  }), ...extractEvidence([...changed].map(index => sources[index]))]) {
    const key = `${record.sourceId}:${record.rawExcerpt.trim()}`;
    const saved = records.get(key);
    records.set(key, saved ? {
      ...saved,
      signals: Array.from(new Set([...saved.signals, ...record.signals])),
    } : record);
  }
  return {
    sources,
    evidence: [...records.values()],
    added: sources.length - existingSources.length,
    refreshed: [...changed].filter(index => index < existingSources.length).length,
  };
}

type Expansion = { type: SourceType; name: string; url: string; text: string; auto?: boolean };

export type AutofillText = { text: string; auto: boolean; sourceKey?: string };

export function autofillTargetKey(url: string, name: string, company: string): string {
  const slug = linkedInProfileSlug(url);
  if (slug) return `linkedin:${slug}`;
  const normalize = (value: string) => comparableText(value).toLowerCase();
  return `person:${normalize(name)}|${normalize(company)}`;
}

/** A field stops being automatic as soon as the operator edits it. */
export function mergeAutofillText(current: AutofillText, incoming: string, sourceKey?: string): AutofillText {
  if (!current.auto && current.text.trim()) return current;
  // A successful new target replaces untouched automatic content, including
  // clearing it when that target has no profile/posts. Never mix two people.
  if (current.auto && current.sourceKey && sourceKey && current.sourceKey !== sourceKey) {
    return { text: incoming.trim(), auto: true, sourceKey };
  }
  if (!incoming.trim()) return current;
  return { text: mergeCapturedText(current.text, incoming), auto: true, ...(sourceKey ? { sourceKey } : {}) };
}

/** Refresh automatic form entries; never replace an operator's pasted/edited text. */
export function mergeAutomaticExpansions(current: readonly Expansion[], incoming: readonly Expansion[], targetChanged = false): Expansion[] {
  const merged = targetChanged ? current.filter(source => !source.auto) : [...current];
  for (const source of incoming) {
    if (!source.text.trim()) continue;
    const index = merged.findIndex(saved => saved.url && samePublicUrl(saved.url, source.url));
    if (index < 0) merged.push({ ...source });
    else if (merged[index].auto) {
      merged[index] = { ...merged[index], text: mergeCapturedText(merged[index].text, source.text) };
    }
  }
  return merged;
}
