import type { AdapterResult } from "./adapters";
import type { Depth, SourceDocument } from "./types";

/**
 * The source-capture budget must include the pages an operator just verified.
 * The former positional slice dropped them silently behind pasted posts.
 */
export function selectScanDocuments(results: AdapterResult[], uploadCount: number, _depth: Depth): {
  selected: SourceDocument[]; discovered: number; deferred: number;
} {
  const linkedInProfile = results[1]?.documents ?? [];
  const reviewed = results.slice(3 + uploadCount).flatMap(r => r.documents);
  const postsAndFiles = results.slice(2, 3 + uploadCount).flatMap(r => r.documents);
  const all = [...linkedInProfile, ...reviewed, ...postsAndFiles];
  const selected: SourceDocument[] = [];
  const seen = new Set<string>();
  for (const doc of all) {
    if (!doc.text?.trim()) continue;
    const sourceKey = doc.url ? doc.url.trim().toLowerCase().replace(/\/+$/, "") :
      doc.type + ":" + doc.text.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 160);
    if (seen.has(sourceKey)) continue;
    seen.add(sourceKey); selected.push(doc);
  }
  // Scan depth controls report presentation, not whether verified sources are
  // persisted. Older 3/12-source caps silently lost research on Quick/Deep.
  // Keep a bounded maximum for safety and report any excess as deferred.
  const cap = 60;
  return { selected: selected.slice(0, cap), discovered: selected.length, deferred: Math.max(0, selected.length - cap) };
}
