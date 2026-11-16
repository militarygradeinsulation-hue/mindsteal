import type { SourceDocument } from "./types";

/**
 * Search listings can corroborate public identity, but they are not retrieved
 * primary page text and cannot support behavioral evidence. Older saved scans
 * identify these records with the same prefix, so keep backward compatibility.
 */
export function isResearchSearchPreview(source: Pick<SourceDocument, "name" | "observationType">): boolean {
  return source.observationType === "observed" && /^Search result corroboration:/i.test(source.name.trim());
}
