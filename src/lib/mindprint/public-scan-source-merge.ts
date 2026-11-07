import type { AutofillResult } from "./autofill.functions";

/**
 * Search results must never be silently combined with a different namesake.
 * Exact LinkedIn URL attribution is checked separately before this helper.
 */
export function namesCompatibleForPublicScan(supplied: string, retrieved: string): boolean {
  if (!supplied.trim() || !retrieved.trim()) return true;
  const tokens = (name: string) => name.toLowerCase().replace(/[^a-z\s-]/g, " ")
    .split(/[\s-]+/).filter(part => part.length > 0 && !["mr", "mrs", "ms", "dr", "prof"].includes(part));
  const expected = tokens(supplied), actual = tokens(retrieved);
  if (expected.length < 2 || actual.length < 2) return false;
  return expected[expected.length - 1] === actual[actual.length - 1] &&
    expected[0][0] === actual[0][0];
}

/**
 * Combine verified public research with explicitly authorized professional
 * writing, keeping two distinct source records and source provenance.
 */
export function mergePublicScanWriting(researched: AutofillResult, provided: AutofillResult): AutofillResult {
  const usable = (text: string) => text && !/^(?:not established|profile identity not verified|contact name not established)$/i.test(text.trim());
  return {
    ...researched,
    name: usable(researched.name) ? researched.name : provided.name,
    role: usable(researched.role) ? researched.role : provided.role,
    company: usable(researched.company) ? researched.company : provided.company,
    headline: usable(researched.headline) ? researched.headline : provided.headline,
    // The public About field must remain verbatim when obtained from a public
    // source. User-pasted text is carried as an explicitly labeled source.
    about: researched.about,
    sources: [...researched.sources, ...provided.sources],
  };
}
